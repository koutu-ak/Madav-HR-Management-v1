import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerCompany } from '../src/index.ts';

const own = { readCompany: async (id: string) => (id === 'mine' ? { id, name: 'Paper Lantern Bakery' } : undefined) };
const never = () => assert.fail('nothing went wrong');

test('the own company is answered with its name, and with nothing more', async () => {
  assert.deepEqual(await answerCompany(own, 'mine', never), { state: 'company', name: 'Paper Lantern Bakery' });
});

test('one the records do not give, and any while nobody is known, are one and the same nothing, and no fault', async () => {
  assert.equal(await answerCompany(own, 'another', never), undefined);
  assert.equal(await answerCompany(undefined, 'mine', never), undefined);
});

test('records that cannot be reached are answered, never thrown, and the fault is reported', async () => {
  const faults: unknown[] = [];
  const lost = new Error('no connection');
  assert.deepEqual(await answerCompany({ readCompany: () => Promise.reject(lost) }, 'mine', (fault) => faults.push(fault)), { state: 'away' });
  assert.deepEqual(faults, [lost]);
});
