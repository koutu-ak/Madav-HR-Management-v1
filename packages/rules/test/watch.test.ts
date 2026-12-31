import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FaultKind, FaultNote } from '@madav-hr-management-v1/shared';
import { answerWatch, type Watched } from '../src/index.ts';

const now = new Date('2026-12-31T12:00:00Z');
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
const fault = (kind: FaultKind, last: number): FaultNote => ({ number: '482913', kind, place: 'server', count: 2, first: minutesAgo(5000), last: minutesAgo(last) });
const all: Watched = { reached: true, faults: [], whole: true, alarms: [] };

test('each part is well until something goes wrong there, and again an hour after the last time', () => {
  assert.deepEqual(answerWatch(all, now).parts, { screens: 'well', rules: 'well', records: 'well' });
  assert.deepEqual(answerWatch({ ...all, faults: [fault('screen-broken', 59)] }, now).parts, { screens: 'faults', rules: 'well', records: 'well' });
  assert.deepEqual(answerWatch({ ...all, faults: [fault('program-broken', 1), fault('rule-refused', 1)] }, now).parts, { screens: 'well', rules: 'faults', records: 'faults' });
  assert.deepEqual(answerWatch({ ...all, faults: [fault('screen-broken', 60)] }, now).parts, { screens: 'well', rules: 'well', records: 'well' });
});

test('records that do not answer are away, whatever the notes say', () => {
  assert.equal(answerWatch({ ...all, reached: false }, now).parts.records, 'away');
  assert.equal(answerWatch({ ...all, reached: false, whole: false }, now).whole, false);
});

test('without all the notes no part is called well, and what is known to have failed is still said', () => {
  const blind = { ...all, whole: false };
  assert.deepEqual(answerWatch(blind, now).parts, { screens: 'unknown', rules: 'unknown', records: 'unknown' });
  assert.deepEqual(answerWatch({ ...blind, reached: false, faults: [fault('screen-broken', 1)] }, now).parts, { screens: 'faults', rules: 'unknown', records: 'away' });
});

test('the newest fault comes first, and nothing but the agreed fields goes out', () => {
  const more = { ...fault('page-broken', 1), text: 'Amina Example' };
  const { faults, alarms } = answerWatch({ ...all, faults: [fault('screen-broken', 9), more], alarms: [{ kind: 'app-down', place: 'records', since: now, name: 'Amina Example' } as Watched['alarms'][number]] }, now);
  assert.deepEqual(faults.map(({ kind }) => kind), ['page-broken', 'screen-broken']);
  assert.deepEqual(faults[0], { number: '482913', kind: 'page-broken', place: 'server', count: 2, first: '2026-12-28T00:40:00.000Z', last: '2026-12-31T11:59:00.000Z' });
  assert.deepEqual(alarms, [{ kind: 'app-down', place: 'records', since: '2026-12-31T12:00:00.000Z' }]);
});
