import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emailKinds, isEmailAddress, isTestEmailAnswer, isTrialEmailsAnswer, letters, monthsInWords } from '../src/index.ts';

const since = new Date('2027-01-02T09:14:00Z');

test('each kind of email has a letter: a subject, a title that ends in a full stop, and its lines', () => {
  const all = {
    test: letters.test(since),
    alarm: letters.alarm({ kind: 'app-down', place: 'records', since }),
    'log-keep-shorter': letters['log-keep-shorter']({ who: 'Bo Example', months: 12, before: 24, from: since }),
  };
  assert.deepEqual(Object.keys(all).sort(), Object.keys(emailKinds).sort());
  for (const { subject, title, lines } of Object.values(all)) assert.ok(subject && /\.$/.test(title) && lines.length && lines.every(Boolean));
  assert.match(all.alarm.lines.join(' '), /The app is down\. Nobody can work\. Since January 2, 2027 at 9:14\sAM UTC, at the records\./);
  assert.match(all['log-keep-shorter'].lines.join(' '), /Bo Example has changed .*: 1 year, where it was 2 years\. It counts from January 2, 2027\./);
  assert.match(letters.alarm({ kind: 'app-down', place: 'constructor', since }).lines.join(' '), /at constructor\./);
});

test('an address is one name at one place, and nothing that a program could read as more', () => {
  for (const right of ['amina@example.com', "o'neil+hr@mail.example.com", 'zoë@bücher.example']) assert.ok(isEmailAddress(right), right);
  for (const wrong of ['', 'amina', '@example.com', 'amina@', 'amina@example', 'a b@example.com', 'a@example.com, b@example.com', 'a@example.com\nBcc: b@example.com', 'Amina <a@example.com>', 'a@b@example.com', `${'a'.repeat(260)}@example.com`, 7, undefined]) assert.ok(!isEmailAddress(wrong), String(wrong));
});

test('months are said as a person says them', () => {
  assert.deepEqual([6, 12, 24].map(monthsInWords), ['6 months', '1 year', '2 years']);
});

test('only an answer that is known is believed', () => {
  assert.ok(isTrialEmailsAnswer({ state: 'away' }) && isTrialEmailsAnswer({ state: 'emails', emails: [], waiting: 0 }) && isTestEmailAnswer({ state: 'asked' }) && isTestEmailAnswer({ state: 'unknown' }));
  for (const wrong of [null, undefined, 'x', {}, { state: 'emails' }, { state: 'sent' }]) assert.ok(!isTrialEmailsAnswer(wrong) && !isTestEmailAnswer(wrong));
});
