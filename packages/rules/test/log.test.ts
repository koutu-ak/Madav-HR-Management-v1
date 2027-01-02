import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOG_LINES } from '@madav-hr-management-v1/shared';
import { answerLog, changeLogKeep, type LogOfOne } from '../src/index.ts';

const at = new Date('2026-12-31T10:00:00Z');
const never = (fault: unknown) => { throw fault; };
const amina = { id: 'a key', name: 'Amina Example' };
const holding = (many: number, more: Partial<LogOfOne> = {}): LogOfOne => ({
  readLog: async ({ most }) => Array.from({ length: Math.min(many, most) }, (_, i) => ({ number: many - i, at, kind: 'signed-in', who: 'Amina Example', fields: {}, id: 'a key' })),
  readLogKeep: async () => ({ months: 24 }),
  changeLogKeep: async (_who, months) => ({ months: 24, next: { months, from: at } }),
  ...more,
});

test('the lines come a part at a time, with a word on whether there are more, and no key goes along', async () => {
  const answer = async (many: number) => { const found = await answerLog(holding(many), {}, undefined, never); return found?.state === 'log' ? found : assert.fail(); };
  assert.deepEqual([(await answer(0)).lines, (await answer(0)).more], [[], false]);
  assert.deepEqual([(await answer(LOG_LINES)).lines.length, (await answer(LOG_LINES)).more], [LOG_LINES, false]);
  assert.deepEqual([(await answer(LOG_LINES + 1)).lines.length, (await answer(LOG_LINES + 1)).more], [LOG_LINES, true]);
  assert.deepEqual(await answer(1), { state: 'log', lines: [{ number: 1, at: at.toISOString(), kind: 'signed-in', who: 'Amina Example', fields: {} }], more: false, keep: { months: 24 } });
});

test('a line of a kind this version does not know is shown and not left out, and a broken chain is said', async () => {
  const newer = holding(1, { readLog: async () => [{ number: 1, at, kind: 'from-tomorrow', fields: { what: 'x' } }] });
  const answer = await answerLog(newer, {}, 7, never);
  assert.deepEqual(answer, { state: 'log', lines: [{ number: 1, at: at.toISOString(), kind: 'unknown', fields: {} }], more: false, keep: { months: 24 }, broken: 7 });
});

test('nobody knows who asks: nothing is there. The records are away: it is said, and nothing was changed', async () => {
  assert.equal(await answerLog(undefined, {}, undefined, never), undefined);
  assert.equal(await changeLogKeep(undefined, amina, 12, never), undefined);
  assert.equal(await changeLogKeep(holding(1), undefined, 12, never), undefined);
  assert.deepEqual(await changeLogKeep(holding(1), amina, 12, never), { state: 'changed', keep: { months: 24, next: { months: 12, from: at.toISOString() } } });
  const faults: unknown[] = [];
  const fails = async () => { throw new Error('away'); };
  const away = holding(1, { readLog: fails, changeLogKeep: fails });
  assert.deepEqual(await answerLog(away, {}, undefined, (fault) => faults.push(fault)), { state: 'away' });
  assert.deepEqual(await changeLogKeep(away, amina, 12, (fault) => faults.push(fault)), { state: 'not-done' });
  // Where it may have been done all the same, nobody says that it was not.
  assert.deepEqual(await changeLogKeep(away, amina, 12, (fault) => faults.push(fault), () => true), { state: 'unknown' });
  assert.equal(faults.length, 3);
});

test('a line that points to a team goes to the page with its name, and never with its key', async () => {
  const key = '40000000-0000-4000-8000-000000000001';
  const names = { key: { name: 'Now', then: 'Then' } };
  const own = { readLogKeep: async () => ({ months: 24 }), readLog: async () => [{ number: 1, at: new Date(0), kind: 'part-closed', who: 'Amina', fields: { part: 'team', key }, names }], changeLogKeep: async () => ({ months: 24 }) };
  const answer = await answerLog(own, {}, undefined, () => undefined);
  assert.ok(!JSON.stringify(answer).includes(key));
  assert.deepEqual(answer?.state === 'log' && answer.lines[0], { number: 1, at: '1970-01-01T00:00:00.000Z', kind: 'part-closed', who: 'Amina', fields: { part: 'team' }, names });
});
