import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCompanyAnswer } from '../src/index.ts';

test('the two answers about a company are known, and anything else is not believed', () => {
  assert.ok(isCompanyAnswer({ state: 'company', name: 'Paper Lantern Bakery' }));
  assert.ok(isCompanyAnswer({ state: 'away' }));
  for (const other of [undefined, null, 'company', {}, { state: 'company' }, { state: 'company', name: 1 }, { name: 'x' }]) assert.equal(isCompanyAnswer(other), false, JSON.stringify(other));
});
