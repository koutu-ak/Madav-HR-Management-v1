import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerAskedCode, answerDone, answerTriedCode, answerWho, staysFor } from '../src/index.ts';

const HOUR = 3_600_000;
const broken = async (): Promise<never> => { throw new Error('away'); };
function reports() { const all: unknown[] = []; return { all, report: (fault: unknown) => { all.push(fault); } }; }

test('12 hours, and 30 days on a device of their own', () => {
  assert.deepEqual([staysFor(false), staysFor(true)], [12 * HOUR, 30 * 24 * HOUR]);
});

test('after asking and after trying the person hears what holds, in whole seconds and minutes, and never less than is left', async () => {
  const { all, report } = reports();
  assert.deepEqual(await answerAskedCode(async () => ({ state: 'sent', again: 60_000 }), report), { state: 'sent', again: 60 });
  assert.deepEqual(await answerAskedCode(async () => ({ state: 'sent', again: 12_001, before: true }), report), { state: 'sent', again: 13, before: true });
  assert.deepEqual(await answerAskedCode(async () => ({ state: 'waits', left: 14.2 * 60_000 }), report), { state: 'waits', minutes: 15 });
  assert.deepEqual(await answerTriedCode(async () => ({ state: 'waits', left: 10 }), report), { state: 'waits', minutes: 1 });
  for (const state of ['signed-in', 'wrong', 'over', 'second'] as const) assert.deepEqual(await answerTriedCode(async () => ({ state }), report), { state });
  assert.equal(all.length, 0);
  assert.deepEqual([await answerAskedCode(broken, report), await answerTriedCode(broken, report), await answerDone(broken, report)], [{ state: 'away' }, { state: 'away' }, { state: 'away' }]);
  assert.equal(all.length, 3);
});

test('who is signed in: as whom, in which company, and which others there are. Nobody, and not known, are two things', async () => {
  const { all, report } = reports();
  const nameOf = async (id: string) => ({ a: 'Seven Kites Travel', b: 'Paper Lantern Bakery' })[id];
  const person = async () => ({ id: 'x', name: 'Eli Example' });
  const nobody = async () => ({ asked: true as const });
  const companies = [{ id: 'b', name: 'Paper Lantern Bakery' }, { id: 'a', name: 'Seven Kites Travel' }];
  assert.deepEqual(await answerWho(async () => ({ who: 'x', company: 'a', companies: ['a', 'b'], person }), nameOf, nobody, report), { state: 'signed-in', who: 'x', person: 'x', name: 'Eli Example', company: companies[1], companies });
  assert.deepEqual(await answerWho(async () => ({ who: 'x', companies: ['a', 'b'], person }), nameOf, nobody, report), { state: 'signed-in', who: 'x', companies });
  assert.deepEqual(await answerWho(async () => undefined, nameOf, nobody, report), { state: 'nobody', asked: true });
  // Their entry ended between two questions: then they are in no company, and no key of it goes out.
  assert.deepEqual(await answerWho(async () => ({ who: 'x', company: 'a', companies: ['a'], person: async () => undefined }), nameOf, nobody, report), { state: 'signed-in', who: 'x', companies: [companies[1]] });
  assert.equal(all.length, 0);
  assert.deepEqual(await answerWho(broken, nameOf, nobody, report), { state: 'away' });
  assert.equal(all.length, 1);
});

test('a company that is not theirs is "not there", and no fault', async () => {
  const { all, report } = reports();
  assert.deepEqual([await answerDone(async () => false, report), await answerDone(async () => true, report), await answerDone(async () => undefined, report)], [undefined, { state: 'done' }, { state: 'done' }]);
  assert.equal(all.length, 0);
});
