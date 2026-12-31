import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGreetingAnswer } from '../src/index.ts';

test('the two answers are known, and anything else is not believed', () => {
  assert.ok(isGreetingAnswer({ state: 'greeting', greeting: 'Hello.' }));
  assert.ok(isGreetingAnswer({ state: 'away' }));
  for (const other of [undefined, null, 'greeting', {}, { state: 'greeting' }, { state: 'greeting', greeting: 1 }, { state: 'else' }]) {
    assert.equal(isGreetingAnswer(other), false, JSON.stringify(other));
  }
});
