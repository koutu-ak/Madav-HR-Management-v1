import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';
import { startTryingRecords, type TryingRecords } from '@madav-hr-management-v1/records';
import { readSettings } from '../src/index.ts';
import { ask, run } from './program.ts';

// A server that should have ended and runs on is a fault, and is said as one.
const LIMIT = { timeout: 15_000 };
let folder: string;
let trying: TryingRecords;
const running: ReturnType<typeof run>[] = [];
const start = (settings: Record<string, string>) => {
  const one = run('main.ts', [], { SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: folder, ...settings });
  running.push(one);
  return one;
};
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  trying = await startTryingRecords();
});
afterEach(async () => {
  for (const one of running.splice(0)) if (one.child.exitCode === null) { one.child.kill('SIGKILL'); await one.ended; }
  await trying.back();
});
after(async () => {
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

test('without the address for the shape the app changes nothing, names the setting in its log, and stays up', LIMIT, async () => {
  const one = start({ DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: '' });
  await one.until(/did not run, and the app goes on[^\n]*0001-greeting\.sql: it has not run, nor have 0002-faults\.sql, 0003-companies\.sql[^\n]*SHAPE_DATABASE_URL/);
  assert.equal(one.child.exitCode, null);
  assert.deepEqual(await trying.directly("select to_regclass('company') as company"), [{ company: null }]);
  // The same on records as the version before left them: they are reached, and the log says what waits.
  await trying.directly(`create table shape_changes (number integer primary key, name text not null, mark text not null, ran timestamptz not null default now());
    alter table shape_changes owner to madav_shape`);
  const old = start({ DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: '' });
  await old.until(/did not run, and the app goes on[^\n]*0003-companies\.sql: it has not run[^\n]*SHAPE_DATABASE_URL/);
  assert.doesNotMatch(old.said(), /wait until the records are reached/);
  assert.doesNotMatch(one.said(), /wait until the records are reached/);
  // Another copy, or somebody by hand, gives the records their shape. Then nothing is missing.
  const two = start({ DATABASE_URL: trying.appAddress });
  await two.until(/have the shape this version needs/);
  const three = start({ DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: '' });
  await three.until(/have the shape this version needs/);
});

test('a role that could see every company: the server does not start, and says why, without the address', LIMIT, async () => {
  for (const [address, why] of [[trying.address, /it is a superuser/], [trying.shapeAddress, /it owns tables, or belongs to a role that does/]] as const) {
    const one = start({ DATABASE_URL: address, SHAPE_DATABASE_URL: trying.shapeAddress });
    assert.equal(await one.ended, 1);
    assert.match(one.said(), /did not start\.\nThe setting DATABASE_URL names a role that could see every company/);
    assert.match(one.said(), why);
    assert.doesNotMatch(one.said(), /for-trying-only|listening/);
  }
});

test('the records are away at the start: it waits for them, and ends as soon as they say that the role is a wrong one', LIMIT, async () => {
  await trying.away();
  const [good, bad] = [start({ DATABASE_URL: trying.appAddress }), start({ DATABASE_URL: trying.address, SHAPE_DATABASE_URL: trying.shapeAddress })];
  const [address = ''] = await Promise.all([good, bad].map(async (one) => (await one.until(/listening at (http:[^"\s]+)/))[1] ?? ''));
  assert.equal((await ask(address))[0], 503);
  await trying.back();
  assert.equal(await bad.ended, 1);
  assert.match(bad.said(), /Madav HR ends\.\nThe setting DATABASE_URL names a role that could see every company[^]*it is a superuser/);
  await good.until(/have the shape this version needs/);
  assert.equal(good.child.exitCode, null);
});

test('a role that may still make temporary tables: the server says so in its log and runs, also when it hears it later', LIMIT, async () => {
  const says = /may still make temporary tables, which it never needs[^\n]*records\.md/;
  const quiet = start({ DATABASE_URL: trying.appAddress });
  await quiet.until(/have the shape this version needs/);
  assert.doesNotMatch(quiet.said(), says);
  await trying.directly('grant temporary on database postgres to madav_app');
  try {
    await start({ DATABASE_URL: trying.appAddress }).until(says);
    await trying.away();
    const later = start({ DATABASE_URL: trying.appAddress });
    await later.until(/listening at/);
    assert.doesNotMatch(later.said(), says);
    await trying.back();
    await later.until(says);
    assert.equal(later.child.exitCode, null);
  } finally {
    await trying.back();
    await trying.directly('revoke temporary on database postgres from madav_app');
  }
});

test('the address for the shape is read, and a wrong one is named without its value', () => {
  const whole = { DATABASE_URL: 'postgres://a@b/c', HOST: '-', PORT: '0', PAGE_FOLDER: '-' };
  assert.equal(readSettings({ ...whole, SHAPE_DATABASE_URL: 'postgres://d@b/c' }).shapeUrl, 'postgres://d@b/c');
  assert.equal(readSettings({ ...whole, SHAPE_DATABASE_URL: ' ' }).shapeUrl, undefined);
  assert.throws(() => readSettings({ ...whole, SHAPE_DATABASE_URL: 'very-hidden' }), (fault: Error) => /SHAPE_DATABASE_URL is not right/.test(fault.message) && !fault.message.includes('very-hidden'));
});
