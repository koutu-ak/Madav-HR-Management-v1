import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { connect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { faultNumber, type WatchAnswer } from '@madav-hr-management-v1/shared';
import { readSettings } from '../src/index.ts';
import { openBrowser, signIn } from './browser.ts';
import { ask, run } from './program.ts';

// Made up. They are put wherever a fault could pick them up, and are then looked for in the notes and in the log.
const NAME = 'Amina Example';
const PAY = '84250';
const PRIVATE = /amina|example|84250/i;

let folder: string;
let trying: TryingRecords;
let records: Records;
let server: ReturnType<typeof run>;
let address: string;

const start = async (more: Record<string, string> = {}) => {
  server = run('main.ts', [], { DATABASE_URL: trying.address, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: folder, ...more });
  address = (await server.until(/listening at (http:[^"\s]+)/))[1] ?? '';
  // Taken away while it still looks at their shape, the records would bring one note more.
  await server.until(/have the shape this version needs/);
};
const tell = (body: string, type = 'application/json') => fetch(`${address}/api/faults`, { method: 'POST', headers: { 'content-type': type }, body });
const toldNow = (count = 1) => JSON.stringify({ faults: [{ kind: 'screen-broken', place: 'screen home', count }] });
/** The page for us opens for who is signed in. */
const amina = openBrowser('');
const signedIn = () => signIn(amina, trying, 'amina@example.com', false, address);
const watch = async () => (await amina.ask('/api/watch', 'GET', undefined, {}, address)).is as unknown as WatchAnswer;
/** Every note, with everything that stands in it. */
const notes = () => trying.directly<{ kind: string; place: string; number: string; count: string }>('select * from fault order by kind, place');

before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  trying = await startTryingRecords();
  records = openRecords(trying.address, { onLost: () => undefined });
  await records.shape();
  await records.changeGreeting('Hello.');
  await trying.companies();
  await trying.people();
});
// A test that is red leaves nothing running.
afterEach(async () => {
  if (server?.child.exitCode === null) { server.child.kill('SIGKILL'); await server.ended; }
  await trying.back();
});
after(async () => {
  await records?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

describe('the server and what it writes down', { timeout: 120_000 }, () => {
  test('a name and a pay in a question that fails, in the address and in a fault of the page stand neither in the notes nor in the log', async () => {
    await start();
    // PostgreSQL itself now puts the name and the pay into the text of its fault.
    await trying.directly(`alter table greeting rename to greeting_kept;
      create table typed (what text); insert into typed values ('${NAME} earns ${PAY}');
      create view greeting as select cast(what as integer)::text as words from typed`);
    await trying.directly('grant select on greeting to madav_app');
    await assert.rejects(records.readGreeting(), new RegExp(`${NAME} earns ${PAY}`));
    const typed = `name=${encodeURIComponent(NAME)}&pay=${PAY}`;
    const failed = await fetch(`${address}/api/greeting?${typed}`);
    assert.equal(failed.status, 503);
    assert.equal(failed.headers.get('fault-number'), faultNumber('value-refused', '/api/greeting'));
    assert.doesNotMatch(await failed.text(), PRIVATE);

    for (const where of [`/api/people/${encodeURIComponent(NAME)}?pay=${PAY}`, `/people?${typed}`, `/%E0%A4%A/${PAY}`, `/assets/${PAY}.js`]) await fetch(address + where);
    for (const body of [
      `{"faults":[{"kind":"screen-broken","place":"screen home","count":1,"text":"${NAME} earns ${PAY}"}]}`,
      `{"faults":[{"kind":"screen-broken","place":"screen ${NAME}","count":1}]}`,
      `{"faults":[{"kind":"${NAME}","place":"screen home","count":1}]}`,
      `${NAME} earns ${PAY}`,
    ]) for (const type of ['application/json', 'text/plain']) {
      const refused = await tell(body, type);
      assert.ok(refused.status === 400 || refused.status === 415, String(refused.status));
      assert.doesNotMatch(await refused.text(), PRIVATE);
    }
    assert.equal((await tell(toldNow(2))).status, 204);
    // Not even a question of HTTP at all.
    const line = connect(Number(new URL(address).port), '127.0.0.1');
    line.write(`${NAME} ${PAY}\r\n\r\n`);
    line.resume();
    await once(line, 'close');

    // A connection that is lost while nobody asks, with everything it holds inside.
    await trying.directly('select pg_terminate_backend(pid) from pg_stat_activity where pid <> pg_backend_pid() and backend_type = $$client backend$$');
    await server.until(/connection-lost, at records/);
    await trying.directly('drop view greeting; drop table typed; alter table greeting_kept rename to greeting');
    assert.equal((await ask(address))[0], 200);
    assert.equal(await server.stop(), 0);

    const written = await notes();
    assert.deepEqual(written.filter(({ kind }) => kind !== 'connection-lost').map(({ kind, place, count }) => [kind, place, Number(count)]), [['screen-broken', 'screen home', 2], ['value-refused', '/api/greeting', 1]]);
    assert.deepEqual(Object.keys(written[0] ?? {}).sort(), ['count', 'first_time', 'kind', 'last_time', 'number', 'place']);
    assert.doesNotMatch(JSON.stringify(written), PRIVATE);
    assert.doesNotMatch(server.said(), PRIVATE);
    assert.match(server.said(), new RegExp(`Fault ${faultNumber('value-refused', '/api/greeting')}: value-refused, at /api/greeting`));
    for (const one of server.said().trim().split('\n')) assert.ok(one.length < 300, `one short line: ${one}`);
  });

  test('the same fault a thousand times, many at once: one note with the right count', async () => {
    await trying.directly('truncate fault');
    await trying.directly('alter table greeting rename to elsewhere');
    await start();
    for (let turn = 0; turn < 10; turn += 1) await Promise.all(Array.from({ length: 100 }, () => fetch(`${address}/api/greeting`).then((answer) => answer.text())));
    await trying.directly('alter table elsewhere rename to greeting');
    assert.equal(await server.stop(), 0);
    assert.deepEqual((await notes()).map(({ kind, place, count }) => [kind, place, Number(count)]), [['question-refused', '/api/greeting', 1000]]);
  });

  test('without the setting the page for us is not there, and the other doors say one word', async () => {
    await start();
    assert.equal((await fetch(`${address}/api/watch`)).status, 404);
    const health = async (where: string) => { const answer = await fetch(address + where); return [answer.status, await answer.json()]; };
    assert.deepEqual(await health('/api/health'), [200, { state: 'well' }]);
    assert.deepEqual(await health('/api/health/records'), [200, { state: 'well' }]);
    await trying.away();
    await wait(1100);
    assert.deepEqual(await health('/api/health'), [200, { state: 'well' }]);
    assert.deepEqual(await health('/api/health/records'), [503, { state: 'away' }]);
    await trying.back();
    assert.equal(await server.stop(), 0);
    await start({ WATCH_PAGE: 'off' });
    assert.equal((await fetch(`${address}/api/watch`)).status, 404);
    assert.equal(await server.stop(), 0);
  });

  test('the page for us says that the records are away, holds what comes meanwhile, and nothing of it is lost', async () => {
    await trying.directly('truncate fault');
    await start({ WATCH_PAGE: 'on' });
    await signedIn();
    assert.equal((await ask(address))[0], 200);
    assert.deepEqual(await watch(), { parts: { screens: 'well', rules: 'well', records: 'well' }, alarms: [], faults: [], whole: true });
    await trying.away();
    const failed = await fetch(`${address}/api/greeting`);
    assert.equal(failed.headers.get('fault-number'), faultNumber('records-away', '/api/greeting'));
    assert.equal((await tell(toldNow())).status, 204);
    await wait(1100);
    const away = await watch();
    assert.equal(away.parts.records, 'away');
    assert.equal(away.whole, false);
    assert.deepEqual([away.parts.screens, away.parts.rules], ['faults', 'unknown']);
    assert.ok(away.faults.some(({ number }) => number === failed.headers.get('fault-number')));
    await trying.back();
    await server.until(/are written again/);
    await wait(1100);
    const back = await watch();
    assert.equal(back.whole, true);
    assert.deepEqual(back.faults.filter(({ place }) => place !== 'records').map(({ kind, count }) => [kind, count]).sort(), [['records-away', 1], ['screen-broken', 1]]);
    assert.equal(await server.stop(), 0);
  });

  test('a fault of a screen just before the records go: nobody says afterwards that the screens are well', async () => {
    await trying.directly('truncate fault');
    await start({ WATCH_PAGE: 'on' });
    await signedIn();
    assert.equal((await tell(toldNow())).status, 204);
    assert.equal((await watch()).parts.screens, 'faults');   // it stands in the records now, and in the server no more
    await trying.away();
    await wait(1100);
    assert.deepEqual((await watch()).parts, { screens: 'unknown', rules: 'unknown', records: 'away' });
    await trying.back();
    await wait(1100);
    assert.equal((await watch()).parts.screens, 'faults');
    assert.equal(await server.stop(), 0);
  });

  test('the door for the page takes little at once and not too often, and the app answers on', async () => {
    await start();
    assert.equal((await tell(JSON.stringify({ faults: [], more: 'x'.repeat(10_000) }))).status, 413);
    const answers = await Promise.all(Array.from({ length: 200 }, () => tell(toldNow()).then(({ status }) => status)));
    assert.ok(answers.includes(204) && answers.includes(429));
    assert.ok(answers.filter((status) => status === 204).length <= 120, 'sixty a minute, and the minute may change meanwhile');
    assert.equal((await ask(address))[0], 200);
    assert.equal(await server.stop(), 0);
  });

  test('what breaks where nothing holds it is written down without its text, and the program ends', async () => {
    await trying.directly('truncate fault');
    const src = new URL('../src/', import.meta.url).href;
    const settings = { databaseUrl: trying.address, host: '127.0.0.1', port: 0, pageFolder: folder };
    settings.databaseUrl = trying.appAddress;   // the superuser is refused at the start
    const program = `
      import { startServer } from '${src}server.ts';
      import { whenBroken } from '${src}stopping.ts';
      const server = await startServer(${JSON.stringify(settings)});
      whenBroken(server);
      setTimeout(() => { throw new Error('${NAME} earns ${PAY}'); }, 100);
      setTimeout(() => { Promise.reject(new Error('${NAME} earns ${PAY}')); }, 100);`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', program]);
    let said = '';
    child.stdout.on('data', (part) => { said += part; });
    child.stderr.on('data', (part) => { said += part; });
    const [code] = await once(child, 'close');
    assert.equal(code, 1);
    assert.match(said, /program-ended, at server/);
    assert.doesNotMatch(said, PRIVATE);
    assert.deepEqual((await notes()).map(({ kind, count }) => [kind, Number(count)]), [['program-ended', 1]]);
  });
});

test('the setting for the page for us is "on" or "off", and missing it is off', () => {
  const whole = { DATABASE_URL: 'postgres://a@b/c', HOST: '-', PORT: '0', PAGE_FOLDER: '-' };
  assert.equal(readSettings({ ...whole, WATCH_PAGE: 'on' }).watchPage, true);
  for (const off of [{}, { WATCH_PAGE: '' }, { WATCH_PAGE: 'off' }]) assert.equal(readSettings({ ...whole, ...off }).watchPage, undefined);
  for (const wrong of ['yes', 'true', 'ON!', '1']) assert.throws(() => readSettings({ ...whole, WATCH_PAGE: wrong }), /WATCH_PAGE is not right/);
});
