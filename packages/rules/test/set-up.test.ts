import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SetUpAnswers } from '@madav-hr-management-v1/shared';
import { answerChanged, answerInvitation, answerNext, answerSettings, answerSetUp, changeFrom, isRightAnswer, nameFrom, takeAnswer } from '../src/index.ts';

const broken = async () => { throw new Error('the records are away'); };
function records(answers: SetUpAnswers = {}) {
  const made: unknown[] = [];
  const kept = { ...answers };
  return { made, read: async () => ({ address: 'fay@example.com', answers: kept }), answer: async (_: string, more: SetUpAnswers) => ({ address: 'fay@example.com', answers: Object.assign(kept, more) }), make: async (_: string, company: unknown) => { made.push(company); return made.length === 1; } };
}
const nothing = () => undefined;

test('the question that comes next is the first one without an answer, and a country without its time zone is asked again', async () => {
  const asks = async (answers: SetUpAnswers) => { const is = await answerSetUp(records(answers), 's', nothing); return is?.state === 'question' && is.question; };
  assert.deepEqual([await asks({}), await asks({ name: 'X' }), await asks({ name: 'X', country: 'US' }), await asks({ name: 'X', country: 'SG' }), await asks({ name: 'X', country: 'SG', size: '1-10' }), await asks({ country: 'SG', size: '1-10' })], ['name', 'country', 'country', 'size', 'size', 'name']);
  assert.equal(await answerSetUp({ read: async () => undefined }, 's', nothing), undefined);
  assert.equal(await answerSetUp(records(), undefined, nothing), undefined);
});

test('the company is made with the last answer and not before, with what is usual in its country', async () => {
  const one = records();
  for (const sent of [{ name: 'X' }, { country: 'SG' }]) assert.equal((await takeAnswer(one, 's', sent, async () => false, nothing))?.state, 'question');
  assert.deepEqual(one.made, []);
  assert.deepEqual(await takeAnswer(one, 's', { size: '1-10' }, async () => false, nothing), { state: 'made' });
  assert.deepEqual(one.made, [{ currency: 'SGD', dates: 'dd/MM/yyyy', numbers: '1,234,567.89', zone: 'Asia/Singapore', person: 'fay' }]);
  // Somebody went back, with everything answered: another name does not make it.
  const back = records({ name: 'X', country: 'SG', size: '1-10' });
  assert.equal((await takeAnswer(back, 's', { name: 'Y' }, async () => false, nothing))?.state, 'question');
  assert.deepEqual(back.made, []);
});

test('who has nothing to set up is led to the company they have, or to nothing. A fault is told, and nothing is claimed', async () => {
  const none = { answer: async () => undefined, make: broken };
  assert.deepEqual(await takeAnswer(none, 's', { name: 'X' }, async () => true, nothing), { state: 'made' });
  assert.equal(await takeAnswer(none, 's', { name: 'X' }, async () => false, nothing), undefined);
  const faults: unknown[] = [];
  const report = (fault: unknown) => { faults.push(fault); };
  assert.deepEqual(await takeAnswer({ ...records({ name: 'X', country: 'SG' }), make: broken }, 's', { size: '1-10' }, async () => false, report), { state: 'away' });
  assert.deepEqual(await answerInvitation({ look: broken }, 'i', undefined, report), { state: 'away' });
  assert.deepEqual(await answerSettings({ readSettings: broken } as never, report), { state: 'away' });
  assert.deepEqual(await answerNext({ readNext: broken }, report), { state: 'away' });
  assert.deepEqual([await answerChanged(broken, report), await answerChanged(broken, report, () => true), await answerChanged(async () => false, report)], [{ state: 'not-done' }, { state: 'unknown' }, undefined]);
  assert.equal(faults.length, 6);
  assert.deepEqual(await answerInvitation({ look: async () => undefined }, 'i', undefined, nothing), { state: 'none' });
});

test('a value nobody can choose is refused, and the list stands in its order, whatever a newer version has written', async () => {
  assert.deepEqual([isRightAnswer({ country: 'US' }), isRightAnswer({ country: 'US', zone: 'America/Chicago' }), isRightAnswer({ country: 'XX' }), isRightAnswer({ name: 'X' })], [false, true, async () => false, true]);
  for (const [setting, right, wrong] of [['currency', 'EUR', 'XXX'], ['zone', 'Europe/Berlin', 'Nowhere/City'], ['dates', 'dd.MM.yyyy', 'yyyy!MM!dd'], ['numbers', '1.234.567,89', '1;234;567!89']] as const) { assert.ok(changeFrom({ setting, value: right })); assert.equal(changeFrom({ setting, value: wrong }), undefined, wrong); }
  const answer = await answerNext({ readNext: async () => [{ thing: 'people', how: 'done' }, { thing: 'later-thing', how: 'done' }] }, nothing);
  assert.deepEqual(answer?.state === 'next' && answer.things, [{ thing: 'your-name' }, { thing: 'places' }, { thing: 'teams' }, { thing: 'people', gone: 'done' }, { thing: 'inviting' }]);
  assert.deepEqual([nameFrom('fay.example@example.com'), nameFrom('x')], ['fay.example', 'x']);
});
