import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openRecords, type Records } from '../src/index.ts';
import { fillLog, startLogRecords } from './log-records.ts';

const LINES = 2_000_000;
const DAY = 86_400_000;
let started: Awaited<ReturnType<typeof startLogRecords>>;
let records: Records;
before(async () => {
  started = await startLogRecords();
  // 700 days, so that none is old enough to go. Person 1 does a million of them, and the people are as many as a large company sees in years.
  await fillLog(started.trying, started.a.id, { lines: LINES, days: 700, people: 2000 });
  records = openRecords(started.trying.appAddress, { onLost: () => undefined });
}, { timeout: 300_000 });
after(async () => {
  await records?.close();
  await started?.trying.stop();
});

test('with two million lines the log opens, is searched and goes down in under a second, each time', async (t) => {
  const own = records.of(started.a.id);
  const day = (i: number) => new Date(Date.now() - i * DAY).toISOString();
  for (const [what, question, least] of [
    ['opened', {}, 51], ['far down', { before: 1000 }, 51], ['one day', { from: day(300), to: day(299) }, 51], ['one kind', { kind: 'signed-in' }, 51], ['a rare kind', { kind: 'bank-account-changed' }, 51],
    ['one person', { person: 'person 1234' }, 51], ['the one who does half of everything', { person: 'person 1' }, 51], ['everybody, by one letter', { person: 'p' }, 51],
    ['that one, a rare kind, on one day', { person: 'person 1', kind: 'bank-account-changed', from: day(300), to: day(299) }, 0], ['one person, a kind they never did', { person: 'person 1234', kind: 'log-removed' }, 0],
    ['the one of half of everything, a kind they never did', { person: 'person 1', kind: 'log-removed' }, 0], ['nobody', { person: 'nobody' }, 0],
  ] as const) {
    const start = performance.now();
    const found = await own.readLog({ ...question, most: 51 });
    const took = performance.now() - start;
    t.diagnostic(`${what}: ${took.toFixed(0)} ms, ${found.length} lines`);
    assert.ok(found.length >= least, what);
    assert.ok(took < 1000, `${what}: ${took.toFixed(0)} ms`);
  }
});

test('an act is written as quickly as on the first day, and every mark of two million lines is checked', async (t) => {
  const own = records.of(started.a.id);
  let start = performance.now();
  for (let i = 0; i < 20; i += 1) await own.signedIn({ id: '10000000-0000-4000-8000-000000000001', name: 'Person 1' });
  const each = (performance.now() - start) / 20;
  t.diagnostic(`an act with its line: ${each.toFixed(1)} ms`);
  assert.ok(each < 200);
  start = performance.now();
  const { broken, lines } = await own.checkLog();
  t.diagnostic(`all marks checked: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  assert.deepEqual([broken, lines], [undefined, LINES + 20]);
});
