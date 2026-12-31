import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import type { IncomingHttpHeaders } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type CheckedLog, type KeptCompany, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import type { LogAnswer } from '@madav-hr-management-v1/shared';
import { readSettings } from '../src/index.ts';
import { keepLogs } from '../src/log-keeping.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { companyOf, THINGS, tryDoors } from './doors.ts';

let folder: string;
let trying: TryingRecords;
let records: Records;
let server: RunningServer;
let shut: RunningServer;
let a: KeptCompany;
let b: KeptCompany;
const amina = { id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' };
const personOf = (request: { headers: IncomingHttpHeaders }) => (companyOf(request) ? amina : undefined);

before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  trying = await startTryingRecords();
  const settings = { databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, watchPage: true } as const;
  const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
  try { await shaping.shape(); await shaping.addFirstGreeting('Hello.'); } finally { await shaping.close(); }
  records = openRecords(trying.appAddress, { onLost: () => undefined });
  server = await startServer({ ...settings, logPage: true }, { log: false, companyOf, personOf });
  shut = await startServer(settings, { log: false, companyOf, personOf });
  [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
});
after(async () => {
  await server?.close();
  await shut?.close();
  await records?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

const ask = async (own: KeptCompany | undefined, where: string, body?: unknown, at = server) => {
  const answer = await fetch(`${at.address}/api/log${where}`, { headers: { ...(own && { 'test-person-of': own.id }), ...(body !== undefined && { 'content-type': 'application/json' }) }, ...(body !== undefined && { method: 'PUT', body: JSON.stringify(body) }) });
  return { status: answer.status, is: await answer.json() as Extract<LogAnswer, { state: 'log' }>, number: answer.headers.get('fault-number') };
};

test('every door, with the log open and lines in the other company: nothing of it comes out', async () => {
  // A line of the other company, with a name that stands nowhere else. Digits are taken out: a name with many is made unreadable.
  const things = { ...THINGS, line: { make: async (_: TryingRecords, { id }: KeptCompany, word: string) => {
    const name = `Somebody ${word.replace(/\d/g, 'x')}`;
    await records.of(id).signedIn({ id: crypto.randomUUID(), name });
    return { key: name, marks: [name] };
  } } };
  for (const [own, other] of [[a, b], [b, a]] as const) assert.deepEqual((await tryDoors(server, trying, own, other, undefined, things)).wrong, []);
  assert.deepEqual((await tryDoors(server, trying, undefined, a, undefined, things)).wrong, []);
  const [line] = await records.of(b.id).readLog({ person: 'somebody', most: 1 });
  assert.equal((await ask(a, `?person=${encodeURIComponent(line?.who ?? '')}`)).is.lines.length, 0);
  assert.equal((await ask(b, `?person=${encodeURIComponent(line?.who ?? '')}`)).is.lines.length, 1);
});

test('without the setting, and for whom nobody knows, the log is not there', async () => {
  for (const [who, at] of [[a, shut], [undefined, server], [undefined, shut]] as const) {
    assert.equal((await ask(who, '', undefined, at)).status, 404);
    assert.equal((await ask(who, '/keep', { months: 12 }, at)).status, 404);
  }
  const whole = { DATABASE_URL: 'postgres://a@b/c', HOST: '-', PORT: '0', PAGE_FOLDER: '-' };
  assert.equal(readSettings({ ...whole, LOG_PAGE: 'on' }).logPage, true);
  for (const off of [{}, { LOG_PAGE: 'off' }, { LOG_PAGE: '' }]) assert.equal(readSettings({ ...whole, ...off }).logPage, undefined);
  assert.throws(() => readSettings({ ...whole, LOG_PAGE: 'yes' }), /LOG_PAGE is not right/);
});

test('the newest first, a part at a time, searched; and a wrong question is refused without repeating it', async () => {
  for (let i = 0; i < 60; i += 1) await records.of(a.id).signedIn(i % 2 ? amina : { ...amina, id: `10000000-0000-4000-8000-0000000000${10 + i}`, name: 'Bo Example' });
  const first = (await ask(a, '?person=bo%20ex')).is;
  assert.deepEqual([first.lines.length, first.more, first.keep.months], [30, false, first.keep.months]);
  const all = (await ask(a, '')).is;
  assert.deepEqual([all.lines.length, all.more], [50, true]);
  assert.equal((await ask(a, `?before=${all.lines.at(-1)?.number}`)).is.lines[0]?.number, Number(all.lines.at(-1)?.number) - 1);
  assert.doesNotMatch(JSON.stringify(all), /10000000-/, 'no key goes along');
  for (const wrong of ['?kind=84250', '?from=84250', '?before=x84250', '?person=a&person=84250']) {
    const { status, is } = await ask(a, wrong);
    assert.equal(status, 400);
    assert.doesNotMatch(JSON.stringify(is), /84250/);
  }
  for (const wrong of [{}, { months: 84250 }, { months: 12, value: 84250 }, [12]]) assert.equal((await ask(a, '/keep', wrong)).status, 400);
});

test('the log cannot be written: nothing is changed, the person is told, and the fault has its number', async () => {
  const months = async () => { const { keep } = (await ask(a, '')).is; return keep.next?.months ?? keep.months; };
  const before = await months();
  await trying.directly('revoke insert on log from madav_app');
  try {
    const { status, is, number } = await ask(a, '/keep', { months: 60 });
    assert.deepEqual([status, is, /^\d{6}$/.test(number ?? '')], [503, { state: 'not-done' }, true]);
    assert.equal(await months(), before);
  } finally { await trying.directly('grant insert on log to madav_app'); }
  assert.equal((await ask(a, '/keep', { months: 60 })).status, 200);
  assert.equal(await months(), 60);
  const [line] = (await ask(a, '')).is.lines;
  assert.deepEqual([line?.kind, line?.who], ['log-keep-changed', 'Amina Example']);
});

test('each company that uses the app is looked after: old lines go, a broken chain is an alarm once and is said, and a fault is tried again', async () => {
  const said: string[] = [];
  const write = (line: string) => { said.push(line); };
  const alarms: string[] = [];
  const faults: string[] = [];
  let checks: (CheckedLog | Error)[] = [{ lines: 3, newest: 3, mark: '', broken: 2 }, { lines: 3, newest: 3, mark: '', broken: 2 }, new Error('away'), { lines: 3, newest: 3, mark: '' }];
  const asked: string[] = [];
  const logs = keepLogs((company) => ({
    removeOldLines: async () => { asked.push(company); return 5; },
    checkLog: async () => { const [now, ...more] = checks; checks = more; if (!now) { logs.stop(); return { lines: 0, newest: 0, mark: '' }; } if (now instanceof Error) throw now; return now; },
  }), {
    faults: { report: (_fault, place) => { faults.push(place); return ''; } },
    alarms: { raise: async (kind, place) => { alarms.push(`${kind} ${place}`); }, end: async (kind, place) => { alarms.push(`over: ${kind} ${place}`); } },
    log: { info: write, warn: write, error: write },
  }, { first: 1, every: 5, again: 1 });
  logs.saw(a.id);
  logs.saw(a.id);
  for (let i = 0; i < 200 && !alarms.includes('over: information-at-risk log'); i += 1) {
    if (checks.length === 2) assert.equal(logs.brokenOf(a.id), 2);
    await wait(5);
  }
  assert.deepEqual(alarms.slice(0, 3), ['information-at-risk log', 'information-at-risk log', 'over: information-at-risk log']);
  assert.deepEqual([faults, logs.brokenOf(a.id)], [['log'], undefined]);
  logs.stop();
  assert.match(said.join('\n'), /Old lines went from the log of a company, by its own rule: 5\n.*is not whole: line 2/);
  assert.ok(!said.join().includes(a.id) && !said.join().includes(a.name));
  const many = asked.length;
  await wait(30);
  assert.ok(asked.length <= many + 1, 'it stops');
});
