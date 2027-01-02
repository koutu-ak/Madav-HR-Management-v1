import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  askedAddressOf, chosenCompanyOf, codeOf, isAskedCodeAnswer, isDoneAnswer, isTriedCodeAnswer, isWhoAnswer, letters, lineOf, logKinds, plainAddress, screenPlace, SIGN_IN, signOutOf, triedCodeOf,
} from '../src/index.ts';

test('an address is the same however it was typed, and what is none is not taken', () => {
  assert.equal(plainAddress('  Amina@Example.COM '), 'amina@example.com');
  assert.equal(askedAddressOf({ address: 'Zoe\u0308@example.com' }), askedAddressOf({ address: 'zoë@example.com' }));
  for (const wrong of [undefined, null, 'amina@example.com', {}, { address: 'amina' }, { address: '' }, { address: 1 }, { address: 'a@b.c,d@e.f' }, { address: 'a@b.c\nbcc: d@e.f' }, { address: 'a@b.c', more: 1 }, { address: ' '.repeat(2000) }]) assert.equal(askedAddressOf(wrong), undefined, JSON.stringify(wrong));
});

test('a code can be pasted with what stands around it, and with digits as some keyboards write them', () => {
  for (const typed of ['123456', ' 123 456 ', '123-456', '123\u00a0456\n', '123\u2013456', '１２３４５６']) assert.equal(codeOf(typed), '123456', JSON.stringify(typed));
  for (const wrong of ['', '12345', '1234567', '12345a', '12.3456', '-123456e']) assert.equal(codeOf(wrong), undefined, wrong);
  assert.deepEqual(triedCodeOf({ code: '000 001', own: true }), { code: '000001', own: true });
  for (const wrong of [{ code: '123456' }, { own: true }, { code: 123456, own: true }, { code: '123456', own: 1 }, { code: '123456', own: true, more: 1 }, { code: ' '.repeat(200) + '123456', own: true }, null, 5]) assert.equal(triedCodeOf(wrong), undefined);
});

test('what is sent and what comes back is looked at before it is believed', () => {
  const key = '10000000-0000-4000-8000-000000000001';
  assert.equal(chosenCompanyOf({ company: key }), key);
  for (const wrong of [{ company: 'x' }, { company: key, more: 1 }, {}, undefined]) assert.equal(chosenCompanyOf(wrong), undefined);
  assert.deepEqual([signOutOf({ everywhere: true }), signOutOf({ everywhere: false }), signOutOf({}), signOutOf({ everywhere: 'yes' })], [true, false, undefined, undefined]);
  assert.ok(isWhoAnswer({ state: 'nobody' }) && isWhoAnswer({ state: 'away' }) && isWhoAnswer({ state: 'signed-in', who: 'x', companies: [] }) && !isWhoAnswer({ state: 'signed-in', companies: [] }));
  assert.ok(isAskedCodeAnswer({ state: 'sent', again: 60 }) && isAskedCodeAnswer({ state: 'waits', minutes: 15 }) && isTriedCodeAnswer({ state: 'second' }) && isDoneAnswer({ state: 'done' }));
  for (const wrong of [undefined, null, {}, { state: 'signed-in' }, { state: 'sent' }, { state: 'waits' }, { state: 'else' }]) {
    assert.ok(!isAskedCodeAnswer(wrong) && !isDoneAnswer(wrong));
    if (wrong?.state !== 'signed-in') assert.ok(!isWhoAnswer(wrong) && !isTriedCodeAnswer(wrong));
  }
});

test('the limits are those that were agreed', () => {
  const minute = 60_000;
  assert.deepEqual([SIGN_IN.digits, SIGN_IN.holds, SIGN_IN.pause, SIGN_IN.wrong, SIGN_IN.waits, SIGN_IN.stays, SIGN_IN.staysOwn], [6, 10 * minute, minute, 5, 15 * minute, 720 * minute, 43_200 * minute]);
});

test('the email with the code never has it in its subject, says until when it holds, and that nobody asks for it', () => {
  const until = new Date('2027-01-02T10:42:00Z');
  for (const second of [false, true]) {
    const { subject, lines, code } = letters['sign-in-code']({ code: '271828', until, second });
    assert.equal(code, '271828');
    assert.ok(!subject.includes('271828'));
    assert.match(lines.join(' '), /10:42/);
    assert.match(lines.join(' '), /give this code to nobody/);
  }
  const waits = letters['sign-in-waits']({ until });
  assert.match(waits.lines.join(' '), /five wrong codes.*10:42/);
  assert.equal(waits.code, undefined);
});

test('signing out and a wait are kinds of the log: who signs out is named, and who typed wrong codes is not known', () => {
  const who = { id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' };
  for (const kind of ['signed-in', 'signed-out', 'signed-out-everywhere']) assert.deepEqual(lineOf({ kind, who }).who, who);
  assert.deepEqual(lineOf({ kind: 'sign-in-waits', forWhom: who }).forWhom, who);
  assert.throws(() => lineOf({ kind: 'sign-in-waits', who, forWhom: who }), /says who did it/);
  assert.throws(() => lineOf({ kind: 'sign-in-waits' }), /does not say for whom/);
  assert.ok(Object.hasOwn(logKinds, 'sign-in-waits'));
  assert.equal(screenPlace('sign-in'), 'screen sign-in');
});
