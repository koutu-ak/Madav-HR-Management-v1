import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { ChangeFault, openRecords, startTryingRecords, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { DatabaseError } from 'pg';
import { shapeRecords } from '../src/shaping.ts';
import { shapeFirst } from '../src/shaping.ts';
import { ask, run } from './program.ts';

let page: string;
let folder: string;
let trying: TryingRecords;
let records: Records;
const running: ReturnType<typeof run>[] = [];

// Each test begins with empty records: a PostgreSQL that has no shape yet.
const begin = async () => {
  trying = await startTryingRecords();
  records = openRecords(trying.address, { onLost: () => undefined });
};
const start = async () => {
  const server = run('main.ts', [], { DATABASE_URL: trying.address, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: page });
  running.push(server);
  return { ...server, address: (await server.until(/listening at (http:[^"\s]+)/))[1] ?? '' };
};
/** Prints the list as a person does. */
const list = async (settings: Record<string, string> = {}) => {
  const { DATABASE_URL, ...rest } = process.env;
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/changes.ts', import.meta.url))], { env: { ...rest, ...settings } });
  let said = '';
  child.stdout.on('data', (part) => { said += part; });
  child.stderr.on('data', (part) => { said += part; });
  const code = await new Promise((resolve) => { child.once('close', resolve); });
  return [code, said] as const;
};

before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  page = path.join(folder, 'page');
  await fs.mkdir(page);
  await fs.writeFile(path.join(page, 'index.html'), '<p>The page.</p>');
});
afterEach(async () => {
  for (const server of running.splice(0)) if (server.child.exitCode === null) await server.stop();
  await records?.close();
  await trying?.stop();
});
after(() => fs.rm(folder, { recursive: true, force: true }));

describe('the app gives the records their shape', { timeout: 60_000 }, () => {
  test('two copies start at once on empty records: each change runs once, and both answer', async () => {
    await begin();
    const [one, two] = await Promise.all([start(), start()]);
    await Promise.all([one, two].map((server) => server.until(/have the shape this version needs/)));
    assert.equal(`${one.said()}${two.said()}`.match(/0001-greeting\.sql has run/g)?.length, 1);
    await records.changeGreeting('Hello.');
    for (const { address } of [one, two]) assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Hello.' }]);
  });

  test('it starts while the records are away, says so on the page, and runs the changes once they are back', async () => {
    await begin();
    await trying.away();
    const server = await start();
    await server.until(/wait until the records are reached/);
    assert.deepEqual(await ask(server.address), [503, { state: 'away' }]);
    assert.equal((await fetch(server.address)).status, 200);
    await trying.back();
    assert.deepEqual(await ask(server.address), [503, { state: 'away' }], 'the records are back, and have no shape yet');
    await server.until(/0001-greeting\.sql has run/);
    await records.changeGreeting('Hello.');
    assert.deepEqual(await ask(server.address), [200, { state: 'greeting', greeting: 'Hello.' }]);
    assert.ok(!server.said().includes('for-trying-only'), 'the password of the records is never written down');
    assert.equal(await server.stop(), 0);
  });

  test('a change that is refused is written down with its file name, and the app goes on with the shape the records have', async () => {
    await begin();
    await records.shape();
    await records.changeGreeting('Hello.');
    await trying.directly("update shape_changes set mark = 'another content' where number = 1");
    const server = await start();
    await server.until(/A change to the records did not run, and the app goes on with the shape they had\. 0001-greeting\.sql: it has run already/);
    assert.deepEqual(await ask(server.address), [200, { state: 'greeting', greeting: 'Hello.' }]);
  });

  test('a change that fails is written down with its file name, and the app stays up', async () => {
    await begin();
    await trying.directly("create type greeting as enum ('in the way')");
    const server = await start();
    await server.until(/did not run[^\n]*0001-greeting\.sql: it did not run, and nothing of it is kept/);
    assert.deepEqual(await ask(server.address), [503, { state: 'away' }]);
    assert.equal(server.child.exitCode, null);
  });

  test('one command prints the list: what has not run, what has, and what a newer version added', async () => {
    await begin();
    const settings = { DATABASE_URL: trying.address };
    assert.match((await list(settings))[1], /^ 0001 {2}greeting +has not run yet$/m);
    await records.shape();
    await trying.directly("insert into shape_changes (number, name, mark) values (9999, 'from-later', 'x')");
    const [code, said] = await list(settings);
    assert.equal(code, 0);
    assert.match(said, /^ 0001 {2}greeting +ran on \d+ \w+ \d{4} at \d\d:\d\d:\d\d UTC$/m);
    assert.match(said, /^ 9999 {2}from-later +ran on .*, by a newer version of the app$/m);
    await trying.away();
    const [failed, why] = await list(settings);
    assert.equal(failed, 1);
    assert.match(why, /The list cannot be shown/);
    assert.ok(!why.includes('for-trying-only'));
    assert.match((await list())[1], /DATABASE_URL is missing/);
  });
});

test('a busy table is tried again, a wrong change is not, and the same fault is written down once', async () => {
  const lines: string[] = [];
  const write = (_: unknown, line?: string) => { lines.push(line ?? String(_)); };
  const log = { info: write, warn: write, error: write };
  const faults = [new Error('away'), new Error('away'), new ChangeFault('0002-x.sql', 'the table is busy', { again: true })];
  let turns = 0;
  const shape = async () => { turns += 1; const fault = faults.shift(); if (fault) throw fault; return ['0002-x.sql']; };
  shapeRecords({ shape }, log, { away: 1, busy: 1 });
  for (let i = 0; i < 100 && turns < 4; i += 1) await wait(10);
  await wait(20);
  assert.equal(turns, 4);
  assert.deepEqual(lines, ['The changes to the records wait until the records are reached', 'A change to the records is tried again later. 0002-x.sql: the table is busy', 'The change 0002-x.sql has run', 'The records have the shape this version needs']);

  let asked = 0;
  shapeRecords({ async shape() { asked += 1; throw new ChangeFault('0003-x.sql', 'it is wrong'); } }, log, { away: 1, busy: 1 });
  await wait(50);
  assert.equal(asked, 1);
  const stop = shapeRecords({ async shape() { asked += 1; throw new Error('away'); } }, log, { away: 10, busy: 10 });
  stop();
  await wait(50);
  assert.equal(asked, 2, 'nothing is tried after the app is stopped');
});

test('a change that was broken off because the records went away is tried again as soon as they are back, and one whose table is busy after the longer pause', async () => {
  const broken = (code?: string) => new ChangeFault('0002-x.sql', 'it did not run', { again: true, cause: code ? Object.assign(new DatabaseError('x', 1, 'error'), { code }) : new Error('Connection terminated') });
  const again = async (fault: ChangeFault) => {
    let asked = 0;
    const stop = shapeRecords({ async shape() { asked += 1; if (asked === 1) throw fault; return []; } }, { info() {}, warn() {}, error() {} }, { away: 5, busy: 60_000 });
    await wait(300);
    stop();
    return asked > 1;
  };
  // The connection went, PostgreSQL was told to stop, and it is just starting. Then: a table somebody is using.
  assert.deepEqual(await Promise.all([broken(), broken('57P01'), broken('57P03'), broken('55P03')].map(again)), [true, true, true, false]);
});

test('before the start: what is refused stops it, a busy table does so only when it stays busy, and records that are away do not', async () => {
  const log = { info() {}, warn() {}, error() {} };
  const fault = (again: boolean, code?: string) => new ChangeFault('0002-x.sql', 'it did not run.', { again, said: 'Amina', cause: code ? Object.assign(new DatabaseError('x', 1, 'error'), { code }) : new Error('Connection terminated') });
  /** These faults come one after the other, and then it goes well. */
  const first = async (...faults: unknown[]) => {
    let asked = 0;
    const shape = async () => { asked += 1; if (faults.length) throw faults.shift(); return []; };
    return [await shapeFirst({ shape }, log, { tries: 3, pause: 1 }).catch((thrown: Error) => thrown.message), asked];
  };
  const stopped = 'A change to the records did not run, so this version does not start. 0002-x.sql: it did not run.';
  assert.deepEqual(await first(), [true, 1]);
  assert.deepEqual(await first(fault(false, '42P07')), [`${stopped} PostgreSQL gives it the code 42P07.`, 1]);
  assert.deepEqual(await first(fault(true, '55P03'), fault(true, '55P03')), [true, 3]);
  assert.deepEqual(await first(...Array.from({ length: 3 }, () => fault(true, '55P03'))), [`${stopped} PostgreSQL gives it the code 55P03.`, 3]);
  for (const away of [fault(true), fault(true, '57P01')]) assert.deepEqual(await first(away), [false, 1]);
});
