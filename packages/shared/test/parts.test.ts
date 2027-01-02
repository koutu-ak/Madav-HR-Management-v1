import assert from 'node:assert/strict';
import { test } from 'node:test';
import { belongingSentOf, isPartAnswer, newPartOf, partChangeOf, plainName } from '../src/index.ts';

const ID = '40000000-0000-4000-8000-000000000001';

test('two names are the same whatever their capitals, blanks and accents, and two that only look alike in our writing are not', () => {
  for (const [one, two] of [['Café Nord', 'CAFE\u0301  nord'], ['Straße', 'STRASSE'], ['İstanbul', 'istanbul'], ['Ｓａｌｅｓ', 'sales'], ['مُحَمَّد', 'محمد']] as const) assert.equal(plainName(one), plainName(two), one);
  for (const [one, two] of [['की', 'का'], ['が', 'か'], ['Sales 1', 'Sales 2'], ['Sales & Co', 'Sales Co'], ['東京', '京都']] as const) assert.notEqual(plainName(one), plainName(two), one);
});

test('what is sent is taken only in its form, and a name as it is kept', () => {
  assert.deepEqual(newPartOf('place', { id: ID, name: ' Old   mill ', country: 'GB' }), { id: ID, name: 'Old mill', country: 'GB' });
  assert.deepEqual(newPartOf('team', { id: ID, name: 'Sales', above: null }), { id: ID, name: 'Sales', above: null });
  for (const wrong of [{ id: ID, name: 'X' }, { id: 'x', name: 'X', country: 'GB' }, { id: ID, name: ' ', country: 'GB' }, { id: ID, name: 'X', country: 'GB', above: ID }, { id: ID, name: 'X', country: 'GB', open: false }, null, []]) assert.equal(newPartOf('place', wrong), undefined, JSON.stringify(wrong));
  assert.equal(newPartOf('team', { id: ID, name: 'X', country: 'GB' }), undefined);
  for (const right of [{ name: 'X' }, { name: 'X', sure: true }, { above: null }, { above: ID }, { open: true }, { open: false }, { open: false, people: null, teams: ID }]) assert.deepEqual(partChangeOf('team', right), right);
  for (const wrong of [{}, { name: 'X', open: true }, { above: 'x' }, { open: 'no' }, { open: true, people: ID }, { open: false, name: 'X' }]) assert.equal(partChangeOf('team', wrong), undefined, JSON.stringify(wrong));
  // Only a team stands under another one, and nobody is ever without a legal company.
  for (const wrong of [{ above: null }, { open: false, teams: null }]) assert.equal(partChangeOf('place', wrong), undefined);
  assert.equal(partChangeOf('legal-company', { open: false, people: null }), undefined);
  assert.deepEqual(belongingSentOf({ place: null, team: ID }), { place: null, team: ID });
  for (const wrong of [{}, { legalCompany: null }, { place: 'x' }, { person: ID }]) assert.equal(belongingSentOf(wrong), undefined, JSON.stringify(wrong));
  for (const strange of [{ state: 'same-name' }, { state: 'asks', people: '1', teams: 0 }, { state: 'gone' }, undefined]) assert.equal(isPartAnswer(strange), false);
});
