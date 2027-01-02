import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { TRIAL_DAYS } from '@madav-hr-management-v1/shared';
import { madeUp, NoTrialFault, openRecords, openTrialVersion, recordsFault, RoleFault, startTryingRecords, type Records, type TryingRecords } from '../src/index.ts';
import { appAddress, makeAppRole } from '../src/app-role.ts';
import { asRole } from '../src/trying.ts';

const PASSWORD = 'made-up/for+this=test only%41'.replace(' ', '-');
const DAY = 86_400_000;
let trying: TryingRecords;
/** The address of the owner of some records of their own. As at a hosting service, it may make roles and is nothing more. */
let hosted: (name: string) => Promise<{ owner: string; all: string }>;
const opened: Records[] = [];
const open = (owner: string, trial = false) => {
  const records = openRecords(appAddress(owner, PASSWORD), { onLost: () => undefined, shapeAddress: owner, appPassword: PASSWORD, trial });
  opened.push(records);
  return records;
};
const ask = async (address: string, sql: string) => {
  const client = new Client({ connectionString: address });
  await client.connect();
  try { return (await client.query(sql)).rows; } finally { await client.end(); }
};
before(async () => {
  trying = await startTryingRecords();
  await trying.directly('drop owned by madav_shape, madav_app; drop role madav_shape, madav_app');
  await trying.directly("create role trying_owner login createrole password 'for-trying-only'");
  await trying.directly("create role trying_weak login password 'for-trying-only'");
  hosted = async (name) => {
    await trying.directly(`create database ${name} owner trying_owner`);
    const all = Object.assign(new URL(trying.address), { pathname: `/${name}` }).href;
    return { all, owner: asRole(all, 'trying_owner') };
  };
});
after(async () => {
  await Promise.all(opened.map((one) => one.close()));
  await trying?.stop();
});

describe('the role of the app is made by itself', () => {
  test('an owner who is no superuser makes it, and twice changes nothing', async () => {
    const { owner, all } = await hosted('role_made');
    await assert.rejects(makeAppRole(asRole(all, 'trying_weak'), PASSWORD), (fault) => fault instanceof RoleFault && /could not be made \(code 42501\)/.test(fault.message));
    // Two copies of the app start at the same moment.
    await Promise.all([makeAppRole(owner, PASSWORD), makeAppRole(owner, PASSWORD), makeAppRole(owner, PASSWORD)]);
    const kept = () => trying.directly("select rolpassword, rolsuper, rolcreaterole, rolbypassrls from pg_authid where rolname = 'madav_app'");
    const first = await kept();
    assert.match(JSON.stringify(first), /SCRAM-SHA-256\$4096:/);
    await makeAppRole(owner, PASSWORD);
    assert.deepEqual(await kept(), first, 'its password is not even written anew');

    const records = open(owner);
    assert.ok((await records.shape()).length);
    assert.deepEqual(await records.stepsAround(), []);
    assert.equal(await records.mayMakeTemporary(), false);
    await records.reached();
  });

  test('another password takes the place of the one before, and the wrong one opens nothing', async () => {
    const { owner } = await hosted('role_changed');
    await makeAppRole(owner, 'another-password-of-it');
    await assert.rejects(ask(appAddress(owner, PASSWORD), 'select 1'), /password authentication failed/);
    await makeAppRole(owner, PASSWORD);
    await ask(appAddress(owner, PASSWORD), 'select 1');
  });

  test('the records are away: that is no fault that stays. An owner who is not let in is one, and no password is told', async () => {
    await assert.rejects(makeAppRole('postgres://a:b@127.0.0.1:1/x', PASSWORD), (fault) => !(fault instanceof RoleFault) && recordsFault(fault) === 'records-away');
    const { owner } = await hosted('role_refused');
    await assert.rejects(makeAppRole(owner.replace('for-trying-only', 'wrong'), PASSWORD), (fault) => fault instanceof RoleFault && /28P01/.test(fault.message) && !fault.message.includes('wrong'));
  });
});

describe('the trial version', () => {
  test('made-up companies go in once, and what is there already stays', async () => {
    const { owner, all } = await hosted('filled');
    const records = open(owner, true);
    assert.equal(await records.readyRole().then(() => records.kind()), 'empty');
    await records.shape();
    assert.equal(await records.kind(), 'empty');
    const trial = openTrialVersion(owner);
    await Promise.all([trial.fill(), trial.fill()]);
    assert.equal(await records.kind(), 'trial');
    for (const { id, name } of madeUp) assert.deepEqual(await records.of(id).readCompany(id), { id, name });
    await ask(all, "update greeting set words = 'Another one.'");
    await trial.moveDay(3);
    await trial.fill();
    assert.equal(await records.readGreeting(), 'Another one.');
    assert.equal((await records.day()).ahead, 3);
    assert.deepEqual(await ask(all, 'select count(*)::int as count from company'), [{ count: madeUp.length }]);
  });

  test('records with companies that nobody has said to be made up are never taken for a trial, and nothing is written into them', async () => {
    const { owner, all } = await hosted('real');
    const records = open(owner, true);
    await records.shape();
    await ask(all, "insert into company (name) values ('A real one')");
    assert.equal(await records.kind(), 'other');
    const trial = openTrialVersion(owner);
    await assert.rejects(trial.fill(), NoTrialFault);
    await assert.rejects(trial.moveDay(1), NoTrialFault);
    assert.deepEqual(await ask(all, 'select (select count(*)::int from company) as companies, (select count(*)::int from trial_version) as trial, (select count(*)::int from greeting) as greeting'), [{ companies: 1, trial: 0, greeting: 0 }]);
  });

  test('the day goes forward and back to today, and what the log shows follows it. What the log does goes by the clock', async () => {
    const { owner } = await hosted('moved');
    const records = open(owner, true);
    await records.shape();
    const trial = openTrialVersion(owner);
    await trial.fill();
    const [company] = madeUp;
    const [who] = company?.people ?? [];
    assert.ok(company && who);
    const own = records.of(company.id);
    const near = (is: Date, ahead: number) => assert.ok(Math.abs(is.getTime() - Date.now() - ahead * DAY) < 2 * 3_600_000, `${is.toISOString()} is not ${ahead} days ahead`);

    near((await records.day()).now, 0);
    const waits = await own.changeLogKeep(who, 6);
    assert.deepEqual([waits.months, waits.next?.months], [24, 6]);
    await trial.moveDay(29);
    near((await records.day()).now, 29);
    assert.equal((await own.readLogKeep()).months, 24);
    await trial.moveDay(31);
    assert.deepEqual(await own.readLogKeep(), { months: 6 }, 'the shorter time counts on that day');
    assert.deepEqual(await own.changeLogKeep(who, 6), { months: 6 });

    // Ten years later every line would be too old. None goes, and the new one has the time of the clock.
    await trial.moveDay(TRIAL_DAYS);
    assert.equal(await own.removeOldLines(), 0);
    await own.signedIn(who);
    const lines = await own.readLog({ most: 10 });
    assert.equal(lines.length, 2);
    for (const { at } of lines) near(at, 0);
    await trial.moveDay(0);
    near((await records.day()).now, 0);
    assert.equal((await own.readLogKeep()).next?.months, 6, 'back to today it waits again');
    assert.equal((await own.checkLog()).broken, undefined);
    for (const wrong of [-1, TRIAL_DAYS + 1]) await assert.rejects(trial.moveDay(wrong), /trial_version_days_ahead_check/);
  });

  test('the real app does not move its day, whatever stands in its records, and its role cannot write it', async () => {
    const { owner } = await hosted('stays');
    const trial = open(owner, true);
    await trial.shape();
    await openTrialVersion(owner).fill();
    await openTrialVersion(owner).moveDay(400);
    const real = open(owner);
    const { now, ahead } = await real.day();
    assert.equal(ahead, 0);
    assert.ok(Math.abs(now.getTime() - Date.now()) < 60_000);
    const [company] = madeUp;
    const [who] = company?.people ?? [];
    assert.ok(company && who);
    await real.of(company.id).changeLogKeep(who, 6);
    assert.equal((await real.of(company.id).readLogKeep()).months, 24);
    assert.equal((await trial.of(company.id).readLogKeep()).months, 6);
    for (const sql of ['update trial_version set days_ahead = 1', 'insert into trial_version default values', 'delete from trial_version', 'truncate trial_version']) {
      await assert.rejects(ask(appAddress(owner, PASSWORD), sql), /permission denied/, sql);
    }
  });
});

test('no question asks the clock which day it is, but for the few that are named here with their reason', async () => {
  const folder = fileURLToPath(new URL('../src/', import.meta.url));
  // How often the clock itself stands in each file. One more is named here, or asks with timeIn.
  const known: Record<string, { times: number; why: string }> = {
    'log.ts': { times: 3, why: 'the log goes by the clock: how long a line has been there, what counts when lines are taken out, and whether a time was set by hand' },
    'emails.ts': { times: 10, why: 'when an email is tried again, and for how long' },
    'faults.ts': { times: 1, why: 'a note about the app itself' },
    'changes.ts': { times: 1, why: 'when a change ran' },
    'sign-in.ts': { times: 20, why: 'how long a code and a sign-in hold, and how long it waits after wrong codes' },
    'named.ts': { times: 3, why: 'which codes, sign-ins and known browsers have run out' },
    'holds.ts': { times: 3, why: 'how long an invitation holds, and when it is taken out' },
    'set-up.ts': { times: 4, why: 'whether a sign-in still holds, and when an invitation was used' },
    'settings.ts': { times: 1, why: 'when something on the list of what comes next was done' },
    'invitations.ts': { times: 1, why: 'when an invitation was taken back' },
    'parts.ts': { times: 1, why: 'when a place, a team or a legal company was closed' },
    'part-names.ts': { times: 1, why: 'until when something had the name it had, which is written down as the log is' },
    'trial-version.ts': { times: 3, why: 'the one place' },
  };
  for (const file of (await fs.readdir(folder)).filter((name) => name.endsWith('.ts'))) {
    const text = (await fs.readFile(folder + file, 'utf8')).replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
    if (['safe.ts', 'guard-programs.ts', 'compare.ts'].includes(file)) continue;   // they read the text of changes, and ask for no day
    const times = text.match(/\b(?:now|clock_timestamp|statement_timestamp|transaction_timestamp|localtimestamp)\(\)|\bcurrent_(?:date|time|timestamp)\b/gi)?.length ?? 0;
    const names = text.match(/Date\.now\(\)|new Date\(\)/g)?.length ?? 0;
    assert.equal(times + names, known[file]?.times ?? 0, `${file}: what holds on a day is asked with timeIn, in src/trial-version.ts`);
  }
});
