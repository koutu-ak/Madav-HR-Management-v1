import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  askedWithInvitationOf, clockIn, companyNameOf, dayIn, firstPersonOf, invitationKeyOf, invitationLink, invitationOf, isDayForm, isNumberForm, letters, nextSentOf, numberIn, settingSentOf, setUpSentOf,
} from '../src/index.ts';

const KEY = 'k'.repeat(43);

test('a name is kept in one line and as it was meant, and one that is empty, too long or made of nothing visible is none', () => {
  for (const [typed, is] of [['X', 'X'], ['  Blue \n Kettle\t', 'Blue Kettle'], ['شركة', 'شركة'], ['می\u200cخواهم', 'می\u200cخواهم'], ['Söhne', 'Söhne'], ['So\u0308hne', 'Söhne'], ['evil\u202eeman', 'evileman'], ['a\u0000b', 'ab'], ['漢'.repeat(200), '漢'.repeat(200)], ['🙂'.repeat(200), '🙂'.repeat(200)]] as const) assert.equal(companyNameOf(typed), is);
  for (const typed of ['', '   ', '\u200b\u200d', 'x'.repeat(201), '🙂'.repeat(201), '\ud800', undefined, 7, ['x']]) assert.equal(companyNameOf(typed), undefined);
});

test('the key of an invitation is found behind "#", and nowhere else', () => {
  const link = invitationLink('https://app.example.com', KEY);
  assert.equal(link, `https://app.example.com/set-up#${KEY}`);
  // What a browser sends of it says nothing of the key.
  assert.ok(!(new URL(link).pathname + new URL(link).search).includes(KEY));
  assert.equal(invitationKeyOf(link), KEY);
  for (const no of ['', '#', `#${KEY}x`, 'https://app.example.com/set-up']) assert.equal(invitationKeyOf(no), undefined);
  assert.equal(invitationOf({ invitation: KEY }), KEY);
  for (const no of [{ invitation: 'x' }, { invitation: KEY, more: 1 }, null, KEY]) assert.equal(invitationOf(no), undefined);
  assert.deepEqual(askedWithInvitationOf({ address: ' Fay@Example.com', invitation: KEY }), { address: 'fay@example.com', invitation: KEY });
  for (const no of [{ address: 'fay@example.com' }, { address: 'x', invitation: KEY }, { address: 'fay@example.com', invitation: 'x' }]) assert.equal(askedWithInvitationOf(no), undefined);
});

test('the email carries the link, and no key in its subject', () => {
  const letter = letters['company-invited']({ link: invitationLink('https://app.example.com', KEY), until: new Date('2027-01-16T10:00:00Z') });
  assert.ok(letter.link?.address.endsWith(KEY) && !letter.subject.includes(KEY) && letter.lines.join().includes('January 16, 2027'));
});

test('what is sent is taken in its form alone', () => {
  assert.deepEqual([setUpSentOf({ name: ' X ' }), setUpSentOf({ size: 'more' }), setUpSentOf({ country: 'NZ' }), setUpSentOf({ country: 'US', zone: 'America/Chicago' })], [{ name: 'X' }, { size: 'more' }, { country: 'NZ' }, { country: 'US', zone: 'America/Chicago' }]);
  for (const no of [{}, null, { name: '' }, { size: '12' }, { country: 7 }, { name: 'X', size: 'more' }, { country: 'NZ', zone: 'x'.repeat(101) }]) assert.equal(setUpSentOf(no), undefined);
  assert.deepEqual(settingSentOf({ setting: 'country', value: 'US', zone: 'America/Chicago' }), { setting: 'country', value: 'US', zone: 'America/Chicago' });
  for (const [setting, value] of [['name', 'X'], ['currency', 'EUR'], ['dates', 'dd.MM.yyyy'], ['numbers', '1.234.567,89'], ['zone', 'Europe/Berlin'], ['size', '1-10']]) assert.deepEqual(settingSentOf({ setting, value }), { setting, value });
  for (const no of [{ setting: 'toString', value: 'x' }, { setting: 'currency', value: 'euro' }, { setting: 'dates', value: 'today' }, { setting: 'numbers', value: '12' }, { setting: 'size', value: '1' }, { setting: 'zone', value: 'UTC', zone: 'UTC' }, { setting: 'first_person', value: 'x' }]) assert.equal(settingSentOf(no), undefined);
  assert.deepEqual(nextSentOf({ thing: 'teams', away: true }), { thing: 'teams', away: true });
  for (const no of [{ thing: 'pay', away: true }, { thing: 'teams' }, { thing: 'teams', away: 1 }]) assert.equal(nextSentOf(no), undefined);
  assert.equal(firstPersonOf({ person: 'x' }), undefined);
});

test('a day, a clock and a number are written as the company does', () => {
  const when = new Date('2026-12-31T23:30:00Z');
  assert.deepEqual(['dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'dd. MM. yyyy'].map((form) => dayIn(form, 'UTC', when)), ['31/12/2026', '12/31/2026', '2026-12-31', '31. 12. 2026']);
  assert.deepEqual([dayIn('dd.MM.yyyy', 'Pacific/Auckland', when), clockIn('Pacific/Auckland', when), clockIn('UTC', new Date('2026-12-31T00:05:00Z'))], ['01.01.2027', '12:30', '00:05']);
  const written = (form: string) => [1234567.891, 999, 1000, -1234.5, 0, 123456789012].map((number) => numberIn(form, number));
  assert.deepEqual(written('1,234,567.89'), ['1,234,567.89', '999.00', '1,000.00', '-1,234.50', '0.00', '123,456,789,012.00']);
  assert.deepEqual(written('12,34,567.89'), ['12,34,567.89', '999.00', '1,000.00', '-1,234.50', '0.00', '1,23,45,67,89,012.00']);
  assert.equal(numberIn('1\u00a0234\u00a0567,89', 1234567.89), '1\u00a0234\u00a0567,89');
  assert.equal(numberIn('1234567,89', 1234567890.5), '1234567890,50');
  assert.equal(numberIn('1.234.567,89', 1234, 0), '1.234');
  assert.ok(!isDayForm('dd.dd.yyyy') && !isDayForm('<dd.MM.yyyy>x') && !isNumberForm('1234567') && !isNumberForm('1,234,567.88'));
});
