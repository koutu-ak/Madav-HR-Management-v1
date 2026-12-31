import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerGreeting } from '../src/index.ts';

test('the answer is the greeting of the records, as it stands there', async () => {
  const faults: unknown[] = [];
  const answer = await answerGreeting({ readGreeting: async () => 'Good morning.' }, (fault) => faults.push(fault));
  assert.deepEqual(answer, { state: 'greeting', greeting: 'Good morning.' });
  assert.deepEqual(faults, []);
});

test('records that cannot be reached are answered, never thrown, and the fault is reported', async () => {
  const faults: unknown[] = [];
  const lost = new Error('no connection');
  const answer = await answerGreeting({ readGreeting: () => Promise.reject(lost) }, (fault) => faults.push(fault));
  assert.deepEqual(answer, { state: 'away' });
  assert.deepEqual(faults, [lost]);
});

test('records without a greeting are reported, and no greeting is made up', async () => {
  const faults: unknown[] = [];
  const answer = await answerGreeting({ readGreeting: async () => undefined }, (fault) => faults.push(fault));
  assert.deepEqual(answer, { state: 'away' });
  assert.match(String(faults[0]), /hold no greeting/);
});
