import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSettings } from '../src/index.ts';
import { run } from './program.ts';

const whole = { DATABASE_URL: 'postgres://a:very-hidden@127.0.0.1:1/x', HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: '/nowhere' };

test('whole settings are read as they are', () => {
  assert.deepEqual(readSettings(whole), { databaseUrl: whole.DATABASE_URL, host: '127.0.0.1', port: 0, pageFolder: '/nowhere' });
});

test('how many doors stand before the app is read, and anything but 0 to 5 stops the start', () => {
  assert.equal(readSettings({ ...whole, FRONT_DOORS: '2' }).frontDoors, 2);
  for (const wrong of ['6', '-1', 'two', '1.5']) assert.throws(() => readSettings({ ...whole, FRONT_DOORS: wrong }), /FRONT_DOORS is not right/, wrong);
});

test('each setting that is missing, empty or wrong is named, and its value is not shown', () => {
  for (const name of Object.keys(whole)) {
    assert.throws(() => readSettings({ ...whole, [name]: undefined }), new RegExp(`${name} is missing`));
    assert.throws(() => readSettings({ ...whole, [name]: ' ' }), new RegExp(`${name} is missing`));
  }
  assert.throws(() => readSettings({ ...whole, PORT: '70000' }), /PORT is not right/);
  assert.throws(() => readSettings({ ...whole, DATABASE_URL: 'mysql://a:very-hidden@b/c' }), (fault: Error) => /DATABASE_URL is not right/.test(fault.message) && !fault.message.includes('very-hidden'));
});

test('the app does not start without a setting, and says which one', async () => {
  const { DATABASE_URL, ...others } = whole;
  const one = run('main.ts', [], others);
  assert.equal(await one.ended, 1);
  assert.match(one.said(), /did not start/);
  assert.match(one.said(), /DATABASE_URL is missing/);
  assert.doesNotMatch(one.said(), /(HOST|PORT|PAGE_FOLDER) is missing/);
});
