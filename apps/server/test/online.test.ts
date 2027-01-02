// The app as the hosting service builds and starts it: exactly what apps/server/render.yaml says, with an owner of the records who is no superuser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { madeUp, startTryingRecords, type TryingRecords } from '@madav-hr-management-v1/records';
import { readRender, renderText, ROOT, type Kept, type Program } from './render.ts';
import { openBrowser, signIn } from './browser.ts';

const LIMIT = { timeout: 60_000 };
const COMMIT = 'a'.repeat(40);
const PEOPLE = 'Trying One: a-long-password, two: another:long-one';
const HEADERS = { authorization: `Basic ${Buffer.from('trying one:a-long-password').toString('base64')}` };
const SECRET = randomBytes(32).toString('base64');

let folder: string;
let program: Program;
let kept: Kept;
let trying: TryingRecords;
before(async () => {
  const file = await readRender();
  assert.deepEqual(Object.keys(file), ['services', 'databases']);
  assert.equal(file.services.length + file.databases.length, 2, 'one program and one PostgreSQL, and nothing more that costs money');
  [program, kept] = [file.services[0] as Program, file.databases[0] as Kept];
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-online-'));
  trying = await startTryingRecords();
  // As at a hosting service: nobody has made any role by hand.
  await trying.directly('drop owned by madav_shape, madav_app; drop role madav_shape, madav_app');
  await trying.directly("create role trying_owner login createrole password 'for-trying-only'");
  await trying.directly("create role trying_weak login password 'for-trying-only'");
});
after(async () => {
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

const running: { stop(signal?: NodeJS.Signals): Promise<number | null> }[] = [];
afterEach(async () => {
  for (const one of running.splice(0)) await one.stop('SIGKILL');
  await trying.back();
});

/** Records of their own, and the address of their owner. */
const records = async (name: string, owner = 'trying_owner') => {
  await trying.directly(`create database ${name} owner ${owner}`);
  const address = (user: string) => Object.assign(new URL(trying.address), { pathname: `/${name}`, username: user }).href;
  return { owner: address(owner), all: address('trying') };
};

/** What the file sets, and nothing of this computer but where its programs are. */
const settings = (owner: string, more: Record<string, string> = {}): Record<string, string> => {
  const given = (one: Program['envVars'][number]): string => {
    if (one.value !== undefined) return one.value;
    if (one.fromDatabase) { assert.deepEqual(one.fromDatabase, { name: kept.name, property: 'connectionString' }); return owner; }
    if (one.generateValue === 'true') return SECRET;
    assert.deepEqual([one.key, one.sync], ['TRIAL_PEOPLE', 'false']);
    return PEOPLE;
  };
  return {
    PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', NODE_ENV: 'production', RENDER_GIT_COMMIT: COMMIT,
    ...Object.fromEntries(program.envVars.map((one) => [one.key, given(one)])),
    // The one thing that differs here: several tests run on this computer at once, and the page goes beside the project.
    PORT: '0', PAGE_FOLDER: path.join(folder, 'page'), ...more,
  };
};

function start(env: Record<string, string>) {
  // bash gives its place to the one program it starts, so the program itself hears that it is to stop. A group of its own, so that nothing is left.
  const child = spawn(program.startCommand, { shell: 'bash', cwd: ROOT, env, detached: true });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => { said += part; });
  const ended = once(child, 'close').then(([code]) => code as number | null);
  const until = async (what: RegExp) => {
    for (let i = 0; i < 400; i += 1) {
      const found = what.exec(said);
      if (found) return found;
      if (child.exitCode !== null) break;
      await wait(50);
    }
    throw new Error(`It never said ${what}. It said:\n${said}`);
  };
  const one = {
    ended, until, said: () => said,
    address: async () => `http://127.0.0.1:${(await until(/listening at http:\/\/[^"\s]+:(\d+)/))[1]}`,
    async stop(signal: NodeJS.Signals = 'SIGTERM') {
      if (child.exitCode === null && child.pid) try { process.kill(-child.pid, signal); } catch { /* it has ended just now */ }
      return ended;
    },
  };
  running.push(one);
  return one;
}
const get = async (address: string, headers: Record<string, string> = HEADERS) => {
  const answer = await fetch(address, { headers });
  return [answer.status, await answer.json().catch(() => undefined)] as const;
};

test('the file names the smallest of each, in one region, and holds no secret', async () => {
  assert.deepEqual([program.type, program.runtime, program.plan, program.region, program.branch], ['web', 'node', '0.5c-512mb', 'virginia', 'main']);
  assert.deepEqual(kept, {
    name: kept.name, plan: '0.1c-256mb', region: program.region, postgresMajorVersion: '18', diskSizeGB: '1', storageAutoscalingEnabled: 'false', ipAllowList: [],
  });
  assert.equal(program.autoDeployTrigger, 'checksPass');
  assert.equal(program.healthCheckPath, '/api/health');
  const text = await renderText();
  assert.doesNotMatch(text, /postgres(ql)?:\/\/|@[a-z]/i);
  assert.deepEqual(program.envVars.filter(({ value }) => value !== undefined).map(({ key }) => key), ['NODE_VERSION', 'HOST', 'PORT', 'PAGE_FOLDER', 'FRONT_DOORS', 'TRIAL']);
});

describe('built and started as the file says', () => {
  before(async () => {
    const [install, build] = program.buildCommand.split(' && ');
    // The set-up of the project has done this part already, here and on GitHub.
    assert.equal(install, 'npm ci --include=dev --no-audit --no-fund');
    // Somebody's shell says "development": the page is the real one all the same.
    const child = spawn(build ?? '', { shell: true, cwd: ROOT, env: settings('', { NODE_ENV: 'development' }), stdio: 'inherit' });
    assert.deepEqual(await once(child, 'close'), [0, null]);
  });

  test('it makes its role, fills itself once, and answers only who gives a right name. Started again, it is the same', LIMIT, async () => {
    const { owner } = await records('started');
    for (const turn of [1, 2]) {
      const one = start(settings(owner));
      const address = await one.address();
      await one.until(/have the shape this version needs/);
      assert.deepEqual(await get(`${address}/api/health`, {}), [200, { state: 'well' }]);
      assert.deepEqual(await get(`${address}/api/version`, {}), [200, { commit: COMMIT }]);
      for (const door of ['/', '/api/health/records', '/api/trial', '/api/watch', '/api/greeting']) assert.equal((await get(address + door, {}))[0], 401, door);
      assert.equal((await get(`${address}/api/health/records`))[0], 200);
      const amina = openBrowser(address, HEADERS);
      assert.equal((await amina.ask('/api/watch')).status, 404);
      await signIn(amina, undefined, 'amina@example.com');
      assert.equal((await amina.ask('/api/watch')).status, 200);
      const trial = (await get(`${address}/api/trial`))[1] as { people: { company: { name: string } }[] };
      assert.deepEqual([...new Set(trial.people.map(({ company }) => company.name))], madeUp.map(({ name }) => name));
      const page = await (await fetch(address, { headers: HEADERS })).text();
      assert.match(page, /<meta name="madav-trial" content="on">/);
      assert.equal(await one.stop(), 0, `stopped cleanly, turn ${turn}`);
      assert.doesNotMatch(one.said(), /for-trying-only|long-password|long-one/);
      assert.ok(!one.said().includes(SECRET));
    }
    const role = await trying.directly<{ may: boolean }>("select rolsuper or rolcreaterole or rolbypassrls as may from pg_roles where rolname = 'madav_app'");
    assert.deepEqual(role, [{ may: false }]);
  });

  test('a version that cannot work ends before it answers, so the one before stays: an owner who may make no role, and records of real companies', LIMIT, async () => {
    await trying.directly("drop owned by madav_app").catch(() => undefined);
    const weak = await records('weak', 'trying_weak');
    const first = start(settings(weak.owner, { APP_PASSWORD: randomBytes(32).toString('base64') }));
    assert.equal(await first.ended, 1);
    assert.match(first.said(), /did not start\.\nThe role madav_app could not be made \(code 42501\)/);
    assert.doesNotMatch(first.said(), /listening/);

    const real = await records('real');
    const one = start(settings(real.owner));
    await one.until(/have the shape this version needs/);
    await one.stop();
    // The trial version has filled it. Without its line, these could be anybody's.
    const { Client } = await import('pg');
    const client = new Client({ connectionString: real.all });
    await client.connect();
    try { await client.query('delete from trial_version'); } finally { await client.end(); }
    const second = start(settings(real.owner));
    assert.equal(await second.ended, 1);
    assert.match(second.said(), /did not start\.\nThe setting TRIAL is "on", and these records hold companies that are not made up/);
    assert.doesNotMatch(second.said(), /listening/);
  });

  test('a change to the records that is refused or breaks off: the new version ends before it answers, and nothing of the change is kept', LIMIT, async () => {
    const { Client } = await import('pg');
    const inside = async (address: string, sql: string) => {
      const client = new Client({ connectionString: address });
      await client.connect();
      try { return (await client.query(sql)).rows as unknown[]; } finally { await client.end(); }
    };
    // Refused: a change that ran was edited afterwards.
    const edited = await records('edited');
    const first = start(settings(edited.owner));
    await first.address();
    await first.stop();
    await inside(edited.owner, "update shape_changes set mark = 'another' where number = 2");
    // Breaks off in the middle: a table it makes is there already.
    const broken = await records('broken');
    await inside(broken.owner, 'create table alarm (strange integer)');
    for (const [address, file] of [[edited.owner, '0002-faults.sql'], [broken.owner, '0002-faults.sql']] as const) {
      const one = start(settings(address));
      assert.equal(await one.ended, 1);
      assert.ok(one.said().includes(`did not start.\nA change to the records did not run, so this version does not start. ${file}: `), one.said());
      assert.doesNotMatch(one.said(), /listening|for-trying-only/);
    }
    assert.deepEqual(await inside(broken.owner, "select to_regclass('fault') as fault, (select max(number) from shape_changes) as newest"), [{ fault: null, newest: 1 }]);
  });

  test('the records are away at the start: the new version gets through, and does the rest as soon as they are back', LIMIT, async () => {
    const { owner } = await records('later');
    await trying.away();
    const one = start(settings(owner));
    const address = await one.address();
    assert.deepEqual(await get(`${address}/api/health`, {}), [200, { state: 'well' }]);
    assert.equal((await get(`${address}/api/health/records`))[0], 503);
    assert.equal((await get(`${address}/api/trial`))[0], 503);
    await trying.back();
    await one.until(/have the shape this version needs/);
    assert.equal((await get(`${address}/api/trial`))[0], 200);
    assert.deepEqual((await get(`${address}/api/greeting`))[1], { state: 'greeting', greeting: 'Welcome to Madav HR.' });
  });

  test('back one version: it runs on records that a newer one has changed already', LIMIT, async () => {
    const { owner } = await records('newer');
    const one = start(settings(owner));
    await one.until(/have the shape this version needs/);
    await one.stop();
    // What a later version does: a table, a column, and its line in the list.
    const { Client } = await import('pg');
    const client = new Client({ connectionString: owner });
    await client.connect();
    try {
      await client.query("create table later (one integer); alter table trial_version add column later text; insert into shape_changes (number, name, mark) values (9999, 'of-a-later-version', 'x')");
    } finally { await client.end(); }
    const before = start(settings(owner));
    const address = await before.address();
    await before.until(/have the shape this version needs/);
    assert.equal((await get(`${address}/api/greeting`))[0], 200);
    assert.equal((await get(`${address}/api/trial`))[0], 200);
    assert.doesNotMatch(before.said(), /"level":"(error|warn)"/);
  });
});
