// What the doors of the places, teams and legal companies do with a question, without any records. That they are shut for strangers is tried in doors.test.ts and guard.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { madeUp, type CompanyRecords, type PartToAdd } from '@madav-hr-management-v1/records';
import { followsFrom } from '@madav-hr-management-v1/rules';
import { openApp } from '../src/answering.ts';
import { addPartDoors } from '../src/part-doors.ts';

const ID = '40000000-0000-4000-8000-000000000001';
const faults = { addPlace: () => undefined, note: () => '482913', report: () => '482913' } as unknown as Parameters<typeof openApp>[0];
function open(own: Partial<CompanyRecords> | undefined) {
  const app = openApp(faults);
  addPartDoors(app, { ownOfFirst: async () => own as CompanyRecords | undefined, personOf: async () => ({ id: ID, name: 'Amina' }), faults });
  const ask = async (method: 'POST' | 'PUT' | 'GET', url: string, payload?: object) => { const answer = await app.inject({ method, url, ...(payload && { payload }) }); return [answer.statusCode, answer.json<{ state?: string }>().state]; };
  return { ask, close: () => app.close() };
}

test('a new place gets its time zone from its country. One without, or with one of another country, is refused before the records are asked', async () => {
  const added: PartToAdd[] = [];
  const { ask, close } = open({ addPart: async (_who, part) => { added.push(part); return { state: 'changed' }; } });
  assert.deepEqual(await ask('POST', '/api/company/places', { id: ID, name: 'Office', country: 'SG' }), [200, 'changed']);
  assert.deepEqual(await ask('POST', '/api/company/places', { id: ID, name: 'Office', country: 'US', zone: 'America/Chicago' }), [200, 'changed']);
  assert.deepEqual(added.map((one) => 'follows' in one && one.follows.zone), ['Asia/Singapore', 'America/Chicago']);
  for (const wrong of [{ country: 'US' }, { country: 'US', zone: 'Europe/Paris' }, { country: 'XX' }, {}]) assert.deepEqual(await ask('POST', '/api/company/places', { id: ID, name: 'Office', ...wrong }), [400, undefined], JSON.stringify(wrong));
  for (const wrong of [{ above: 'x' }, {}, { name: 'X', more: 1 }]) assert.deepEqual(await ask('PUT', `/api/company/teams/${ID}`, wrong), [400, undefined]);
  assert.equal(added.length, 2);
  await close();
});

test('what is no key is the key of nothing, and a fault says that nothing was done, or that nobody knows it', async () => {
  const { ask, close } = open({ changePart: async () => { throw new Error('away'); }, readParts: async () => { throw new Error('away'); } });
  assert.deepEqual(await ask('PUT', `/api/company/teams/${ID}`, { name: 'X' }), [503, 'not-done']);
  assert.deepEqual(await ask('PUT', '/api/company/teams/x', { name: 'X' }), [404, undefined]);
  assert.deepEqual(await ask('PUT', '/api/company/belonging/x', { team: null }), [404, undefined]);
  assert.deepEqual(await ask('GET', '/api/company/parts'), [503, 'away']);
  await close();
  const shut = open(undefined);
  for (const [method, url, body] of [['GET', '/api/company/parts'], ['GET', '/api/company/belonging'], ['PUT', `/api/company/teams/${ID}`, { nonsense: 1 }]] as const) assert.equal((await shut.ask(method, url, body))[0], 404, url);
  await shut.close();
});

test('the made-up places have the time zone that follows from their country', () => {
  for (const { parts } of madeUp) for (const one of parts) if (one.part === 'place') assert.equal(followsFrom(one.follows.country, one.follows.zone)?.zone, one.follows.zone, one.name);
});
