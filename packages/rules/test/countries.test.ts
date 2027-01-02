import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { test } from 'node:test';
import { dayIn, isDayForm, isNumberForm, numberIn } from '@madav-hr-management-v1/shared';
import { answerCountries, followsFrom, usualIn } from '../src/index.ts';

const all = answerCountries('en');

test('every country has its name, a currency, a form for days and one for numbers, and no group of countries or given-up code is among them', () => {
  assert.ok(all.countries.length > 240, String(all.countries.length));
  assert.equal(new Set(all.countries.map(({ id }) => id)).size, all.countries.length);
  for (const { id, name, own, zones } of all.countries) {
    const there = usualIn(id);
    assert.ok(name !== id && own && there, id);
    assert.ok(all.currencies.some((one) => one.id === there.currency), id);
    // The server takes only what has this form, so none may be made that it refuses.
    assert.ok(isDayForm(there.dates) && isNumberForm(there.numbers), `${id}: ${there.dates} ${there.numbers}`);
    assert.match(dayIn(there.dates, 'UTC', new Date(0)), /\d{2,4}\D+\d{2}\D+\d{2,4}/);
    assert.equal(numberIn(there.numbers, 1234567.89), there.numbers, id);
    for (const zone of zones) assert.ok(all.zones[zone], `${id}: ${zone}`);
  }
  for (const no of ['EU', 'UN', 'ZZ', 'DD', 'SU', 'YU', 'XA']) assert.equal(usualIn(no), undefined, no);
});

test('what is usual in a few countries, as anybody there would say', () => {
  const says = (country: string) => { const { currency, dates, numbers } = usualIn(country) ?? {}; return [currency, dates, numbers?.replaceAll('\u00a0', ' ')]; };
  assert.deepEqual(says('US'), ['USD', 'MM/dd/yyyy', '1,234,567.89']);
  assert.deepEqual(says('GB'), ['GBP', 'dd/MM/yyyy', '1,234,567.89']);
  assert.deepEqual(says('DE'), ['EUR', 'dd.MM.yyyy', '1.234.567,89']);
  assert.deepEqual(says('FR'), ['EUR', 'dd/MM/yyyy', '1 234 567,89']);
  assert.deepEqual(says('IN'), ['INR', 'dd/MM/yyyy', '12,34,567.89']);
  assert.deepEqual(says('SE'), ['SEK', 'yyyy-MM-dd', '1 234 567,89']);
});

test('a country with one time zone brings it along, one with several asks, and one whose zone nobody has said takes any', () => {
  assert.equal(followsFrom('SG')?.zone, 'Asia/Singapore');
  assert.equal(followsFrom('US'), undefined);
  assert.equal(followsFrom('US', 'America/Chicago')?.zone, 'America/Chicago');
  for (const [country, zone] of [['US', 'Europe/Paris'], ['SG', 'Europe/Paris'], ['XK', 'Nowhere/City'], ['EU', 'Europe/Paris'], ['toString', 'UTC']] as const) assert.equal(followsFrom(country, zone), undefined, country);
  for (const { id, zones } of all.countries.filter((one) => !one.zones.length)) { assert.equal(followsFrom(id), undefined); assert.equal(followsFrom(id, 'Europe/Belgrade')?.country, id, zones.join()); }
});

test('the names come in the language of the app, in the order of that language', () => {
  const german = answerCountries('de');
  assert.ok(german.countries.some(({ id, name }) => id === 'AT' && name === 'Österreich'));
  const at = (id: string) => german.countries.findIndex((one) => one.id === id);
  assert.ok(at('AT') < at('PL') && at('AT') > at('NZ'));
});

test('no country, currency or time zone stands in our program', async () => {
  const text = (await fs.readFile(new URL('../src/countries.ts', import.meta.url), 'utf8')) + (await fs.readFile(new URL('../src/set-up.ts', import.meta.url), 'utf8'));
  assert.deepEqual(text.match(/['"](?:(?!MM|UTC)[A-Z]{2,3}|(?:Europe|America|Asia|Africa|Pacific)\/\w+)['"]/g) ?? [], []);
});
