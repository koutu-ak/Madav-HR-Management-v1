import assert from 'node:assert/strict';
import { test } from 'node:test';
import { faultKinds, faultNumber, isFaultNumber, readToldFaults, screenPlace, TOLD, type FaultKind } from '../src/index.ts';

test('a fault keeps its number, the same in the page and in the server, and others get another one', () => {
  assert.equal(faultNumber('records-away', '/api/greeting'), '202601');   // fixed here, because people write it down
  const numbers = new Set<string>();
  for (const kind of Object.keys(faultKinds) as FaultKind[]) for (const place of ['/api/greeting', 'records', 'screen home', 'server']) numbers.add(faultNumber(kind, place));
  assert.equal(numbers.size, Object.keys(faultKinds).length * 4);
  for (const number of numbers) assert.ok(isFaultNumber(number), number);
});

test('what the page tells is taken when all of it is known', () => {
  const one = { kind: 'screen-broken', place: 'screen home', count: 2 };
  assert.deepEqual(readToldFaults({ faults: [one] }), [one]);
  assert.equal(screenPlace('Amina Example'), 'screen app');
});

test('nothing else gets through that door, not even beside what is known', () => {
  const one = { kind: 'screen-broken', place: 'screen home', count: 1 };
  const wrong: unknown[] = [
    undefined, null, 'Amina Example', [], {}, { faults: [] }, { faults: one }, { faults: [one], name: 'Amina Example' }, { faults: Array.from({ length: TOLD.faults + 1 }, () => one) },
    ...[
      null, 'x', { ...one, text: 'Amina Example earns 84250' }, { kind: one.kind, place: one.place },
      { ...one, kind: 'Amina Example' }, { ...one, kind: 'toString' }, { ...one, kind: 'records-away' },
      { ...one, place: 'screen Amina Example' }, { ...one, place: 'home' }, { ...one, place: '/people/amina-example' }, { ...one, place: ['screen home'] },
      { ...one, count: 0 }, { ...one, count: 1.5 }, { ...one, count: '1' }, { ...one, count: TOLD.count + 1 }, { ...one, count: Number.NaN },
    ].map((bad) => ({ faults: [one, bad] })),
  ];
  for (const value of wrong) assert.equal(readToldFaults(value), undefined, JSON.stringify(value));
});
