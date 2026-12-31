import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inAddress, isLogAnswer, isLogKeepAnswer, keepOf, lineOf, logKinds, searchOf, wording, type Act, type KindOfAct, type LogKind } from '../src/index.ts';

const amina = { id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' };
const now = '2026-12-31T10:00:00.000Z';
/** A right act of each kind, made from the list itself: a step that adds a kind changes nothing here. */
const right = (kind: LogKind): Act => {
  const { by, forWhom, fields }: KindOfAct = logKinds[kind];
  return { kind, ...(by === 'person' && { who: amina }), ...(forWhom && { forWhom: amina }), fields: Object.fromEntries(Object.entries(fields).map(([name, { example }]) => [name, example])) };
};

test('every kind of act has its words, and carries its own fields alone', () => {
  for (const kind of Object.keys(logKinds) as LogKind[]) {
    assert.ok(wording.log.kind[kind]);
    const one = right(kind);
    const { kind: is, fields } = lineOf(one);
    assert.deepEqual([is, Object.keys(fields)], [kind, Object.keys(logKinds[kind].fields)]);
    for (const wrong of [{ ...one, fields: { ...one.fields, value: 84250 } }, { ...one, note: 'x' }, { ...one, who: one.who ? undefined : amina }, { ...one, forWhom: one.forWhom ? undefined : amina }]) {
      assert.throws(() => lineOf(wrong as Act), (fault: Error) => /cannot be written into the log/.test(fault.message) && !/84250|Amina/.test(fault.message));
    }
    for (const field of Object.keys(fields)) assert.throws(() => lineOf({ ...one, fields: Object.fromEntries(Object.entries(fields).filter(([name]) => name !== field)) }), /is missing, or not in its form/);
  }
  for (const kind of ['', 'toString', 'constructor', 'Signed-in']) assert.throws(() => lineOf({ kind, who: amina }), /its kind is not in the list/);
});

test('a name is kept as it is, and a long number in it is made unreadable, in whatever digits', () => {
  const name = (is: string) => lineOf({ kind: 'signed-in', who: { ...amina, name: is } }).who?.name;
  for (const usual of ['Amina Example', 'Søren Ærø', '陈 小明', 'Henry 8', 'Office 2026']) assert.equal(name(usual), usual);
  assert.equal(name(' Amina 84250 '), 'Amina •••••');
  assert.equal(name('8 4-2/5 0'), '• •-•/• •');
  assert.equal(name('٨٤٢٥٠'), '•••••');
  assert.equal(name('x'.repeat(500))?.length, 200);
  assert.throws(() => name('  '), /the name of who did it is missing/);
});

test('a search goes into an address and comes back as it was, and a wrong one is refused', () => {
  const search = { person: 'Søren & Co', kind: 'signed-in', from: now, to: now, before: 51 } as const;
  assert.deepEqual(searchOf(Object.fromEntries(new URLSearchParams(inAddress(search)))), search);
  assert.equal(inAddress({}), '');
  assert.deepEqual(searchOf({ company: 'x', person: ' ' }), {});
  for (const wrong of [{ kind: 'x' }, { kind: 'toString' }, { from: 'yesterday' }, { to: '2026-12-31' }, { from: '2026-13-31T10:00:00.000Z' }, { before: '-1' }, { before: '1e9' }, { person: ['a', 'b'] }, { person: 'x'.repeat(201) }, { person: 'a\0' }]) assert.equal(searchOf(wrong), undefined, JSON.stringify(wrong));
});

test('how long it is kept is one of the choices, and what comes back is looked at before it is believed', () => {
  assert.equal(keepOf({ months: 12 }), 12);
  for (const wrong of [undefined, null, 12, {}, { months: 1 }, { months: '12' }, { months: 12, company: 'x' }, { months: 84250 }]) assert.equal(keepOf(wrong), undefined);
  assert.ok(isLogAnswer({ state: 'away' }) && isLogAnswer({ state: 'log', lines: [], more: false, keep: { months: 24 } }));
  for (const wrong of [null, {}, { state: 'log' }, { state: 'log', lines: [], more: false }]) assert.ok(!isLogAnswer(wrong));
  assert.ok(isLogKeepAnswer({ state: 'not-done' }) && isLogKeepAnswer({ state: 'unknown' }) && isLogKeepAnswer({ state: 'changed', keep: { months: 24 } }) && !isLogKeepAnswer({ state: 'changed' }) && !isLogKeepAnswer(null));
});
