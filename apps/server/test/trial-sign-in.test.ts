// The trial version with real sign-ins: what choosing a person did there before, signing in as that person does now. And the page for us, for who is signed in.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { madeUp, startTryingRecords, type TryingRecords } from '@madav-hr-management-v1/records';
import type { WatchAnswer } from '@madav-hr-management-v1/shared';
import { startServer, type RunningServer } from '../src/server.ts';
import { openBrowser, signIn } from './browser.ts';

const [bakery, travel] = madeUp;
const IN = { authorization: `Basic ${Buffer.from('trying: for-trying-only'.replace(' ', '')).toString('base64')}` };
let folder: string;
let trying: TryingRecords;
let trial: RunningServer;
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<html><head></head><p>The page.</p></html>');
  trying = await startTryingRecords();
  trial = await startServer({ databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, emailWay: 'trial', logPage: true, watchPage: true, trial: { people: [{ name: 'trying', password: 'for-trying-only' }] } }, { log: false });
});
after(async () => {
  await trial?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

test('the lock stands in front of the sign-in and of the codes, and a cookie of before makes nobody anybody', async () => {
  const outside = openBrowser(trial.address);
  for (const [where, method] of [['/', 'GET'], ['/api/emails', 'GET'], ['/api/sign-in', 'GET'], ['/api/sign-in/code', 'POST'], ['/api/sign-in', 'POST']] as const) assert.equal((await outside.ask(where, method)).status, 401, where);
  const old = openBrowser(trial.address, IN);
  old.cookies.set('madav-trial-person', bakery?.people[0]?.id ?? '');
  assert.equal((await old.ask(`/api/companies/${bakery?.id}`)).status, 404);
  assert.equal((await old.ask('/api/trial/person', 'PUT', { person: bakery?.people[0]?.id })).status, 404);
  assert.equal((await old.ask('/api/trial')).is.me, undefined);
});

test('one signs in there as somebody made up: the own company is there, no other is, the log says it, and the page of the trial knows who it is', async () => {
  const chen = openBrowser(trial.address, IN);
  const shown = (await chen.ask('/api/trial')).is as { people: { id: string; name: string; address: string; company: { name: string } }[] };
  assert.deepEqual(shown.people.map(({ name, address, company }) => [name, address, company.name]), madeUp.flatMap(({ name: company, people }) => people.map(({ name, address }) => [name, address, company])));
  assert.equal((await signIn(chen, undefined, 'chen@example.com')).is.state, 'signed-in', 'with the code from the page of the trial emails');
  assert.equal((await chen.ask('/api/trial')).is.me, travel?.people[0]?.id);
  assert.deepEqual((await chen.ask(`/api/companies/${travel?.id}`)).is, { state: 'company', name: travel?.name });
  assert.equal((await chen.ask(`/api/companies/${bakery?.id}`)).status, 404);
  const log = (await chen.ask('/api/log')).is as { lines: { who: string; kind: string }[] };
  assert.deepEqual([log.lines[0]?.who, log.lines[0]?.kind], ['Chen Example', 'signed-in']);
  await chen.ask('/api/sign-out', 'POST', { everywhere: false });
  assert.equal((await chen.ask('/api/trial')).is.me, undefined);
});

test('the day that was moved counts for what the log says, and not for how long a sign-in holds', async () => {
  const amina = openBrowser(trial.address, IN);
  await signIn(amina, trying, 'amina@example.com');
  assert.equal((await amina.ask('/api/log/keep', 'PUT', { months: 12 })).status, 200);
  const keep = async () => ((await amina.ask('/api/log')).is as { keep: { months: number; next?: object } }).keep;
  assert.ok((await keep()).next);
  assert.equal((await amina.ask('/api/trial/day', 'PUT', { ahead: 40 })).is.ahead, 40);
  assert.deepEqual(await keep(), { months: 12 });
  assert.equal((await amina.ask('/api/trial')).is.me, bakery?.people[0]?.id, 'forty days later, and still signed in');
  assert.equal((await openBrowser(trial.address, IN).ask('/api/trial/day', 'PUT', { ahead: 0 })).status, 200, 'for everybody behind the lock');
});

test('the page for us, for who is signed in: it says that the records are away, and nothing that came meanwhile is lost', async () => {
  const bo = openBrowser(trial.address, IN);
  await signIn(bo, trying, 'bo@example.com');
  const watch = async () => (await bo.ask('/api/watch')).is as unknown as WatchAnswer;
  assert.equal((await watch()).whole, true);
  await trying.away();
  await bo.ask('/api/faults', 'POST', { faults: [{ kind: 'screen-broken', place: 'screen home', count: 1 }] });
  await wait(1100);
  const away = await watch();
  assert.deepEqual([away.parts.records, away.parts.screens, away.whole], ['away', 'faults', false]);
  await trying.back();
  for (let turn = 0; turn < 100 && !(await watch()).whole; turn += 1) await wait(100);
  const back = await watch();
  assert.ok(back.whole && back.faults.some(({ kind }) => kind === 'screen-broken'));
  assert.equal(back.parts.screens, 'faults');
});
