import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainPath } from '../src/address.ts';

test('an address with a slash at its end is the same one', () => {
  for (const [typed, plain] of [['/', '/'], ['/people', '/people'], ['/people/', '/people'], ['/people//', '/people'], ['//', '/'], ['/a/b/', '/a/b']] as const) {
    assert.equal(plainPath(typed), plain, typed);
  }
});
