import assert from 'node:assert/strict';
import { test } from 'node:test';
import { language, languages, wording } from '../src/index.ts';

test('the app speaks one of its languages, and every word of it says something', () => {
  assert.equal(wording, languages[language.code].words);
  const look = (value: unknown, path: string): void => {
    if (typeof value === 'object' && value !== null) { for (const [key, one] of Object.entries(value)) look(one, `${path}.${key}`); return; }
    const said: unknown = typeof value === 'function' ? value('People') : value;
    assert.ok(typeof said === 'string' && said.trim() === said && said.length > 0, path);
    if (typeof value === 'function') assert.ok((said as string).includes('People'), path);
  };
  for (const [code, one] of Object.entries(languages)) look(one.words, code);
});
