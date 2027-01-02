import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerTrialEmails, askTestEmail, changeLogKeep, type LogOfOne } from '../src/index.ts';

const never = (fault: unknown) => { throw fault; };
const asked = new Date('2027-01-02T09:14:00Z');
const content = { subject: 'x', text: 'x', html: 'x' };

test('the page gets what it shows, without the key of an email, and what only a newer version knows is not called more than it is', async () => {
  const emails = [
    { id: 'the key', kind: 'test', to: 'amina@example.com', content, asked, state: 'waiting' },
    { id: 'another', kind: 'from-tomorrow', to: 'amina@example.com', asked, state: 'read', ended: asked },
  ];
  const answer = await answerTrialEmails({ newest: async () => ({ emails, waiting: 1 }) }, 20, never);
  const at = asked.toISOString();
  assert.ok(answer.state === 'emails');
  const marks = answer.emails.map(({ mark }) => mark);
  assert.equal(new Set(marks).size, 2);
  assert.deepEqual(answer, { state: 'emails', waiting: 1, emails: [
    { mark: marks[0], kind: 'test', to: 'amina@example.com', state: 'waiting', asked: at, content },
    { mark: marks[1], kind: 'unknown', to: 'amina@example.com', state: 'in-doubt', asked: at, ended: at },
  ] });
  assert.doesNotMatch(JSON.stringify(answer), /the key|another/);
});

test('the records do not answer: the page is told that they are away, and of a test email that nobody knows', async () => {
  const faults: unknown[] = [];
  const fails = async () => { throw new Error('away'); };
  assert.deepEqual(await answerTrialEmails({ newest: fails }, 20, (fault) => faults.push(fault)), { state: 'away' });
  assert.deepEqual(await askTestEmail(fails, (fault) => faults.push(fault)), { state: 'unknown' });
  assert.deepEqual(await askTestEmail(async () => undefined, never), { state: 'asked' });
  assert.equal(faults.length, 2);
});

test('the owner hears of a log that gets shorter, and of no other change', async () => {
  const told: number[] = [];
  const own = (before: number): LogOfOne => ({
    readLog: async () => [], readLogKeep: async () => ({ months: before }),
    changeLogKeep: async (_who, months, tell) => { if (tell?.({ months, before, from: asked })) told.push(months); return { months }; },
  });
  const change = (before: number, months: number) => changeLogKeep(own(before), { id: 'a key', name: 'Amina Example' }, months, never, undefined, () => ({ kind: 'log-keep-shorter', to: 'amina@example.com', content }));
  await change(24, 12);
  await change(24, 24);
  await change(24, 60);
  assert.deepEqual(told, [12]);
});
