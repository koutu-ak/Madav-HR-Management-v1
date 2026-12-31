import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { afterEach, describe } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from 'pg';
import { openRecords, startTryingRecords, type Records, type TryingRecords } from '../src/index.ts';

let trying: TryingRecords;
let records: Records;
const lost: Error[] = [];

before(async () => {
  trying = await startTryingRecords();
  records = openRecords(trying.address, { onLost: (fault) => lost.push(fault), connectLimit: 500, askLimit: 500 });
  await records.shape();
});
after(async () => {
  await records?.close();
  await trying?.stop();
});
beforeEach(() => records.changeGreeting('Hello.'));

async function directly<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: trying.address });
  await client.connect();
  try { return await work(client); } finally { await client.end(); }
}

test('they are a real PostgreSQL 18', async () => {
  const said = await directly((client) => client.query<{ server_version: string }>('show server_version'));
  assert.match(said.rows[0]?.server_version ?? '', /^18\./);
});

test('a changed greeting is what is read next', async () => {
  await records.changeGreeting('Good morning.');
  assert.equal(await records.readGreeting(), 'Good morning.');
});

test('the words are a value, whatever stands in them', async () => {
  const words = "'); drop table greeting; -- ü 你好 🙂";
  await records.changeGreeting(words);
  assert.equal(await records.readGreeting(), words);
});

test('the shape runs again without harm, and the first greeting never covers one that is there', async () => {
  await records.changeGreeting('Mine.');
  await records.shape();
  await records.addFirstGreeting('The first.');
  assert.equal(await records.readGreeting(), 'Mine.');
});

test('no greeting is said as none, and an empty one is refused', async () => {
  await directly((client) => client.query('delete from greeting'));
  assert.equal(await records.readGreeting(), undefined);
  await assert.rejects(records.changeGreeting('  '));
  await records.addFirstGreeting('The first.');
  assert.equal(await records.readGreeting(), 'The first.');
});

test('more ask at once than there are connections, and each gets the answer', async () => {
  const answers = await Promise.all(Array.from({ length: 50 }, () => records.readGreeting()));
  assert.deepEqual(new Set(answers), new Set(['Hello.']));
});

// Where a limit is lost, these two would wait for ever. So they have a limit of their own, and what they hold is let go after it.
describe('every wait has a limit', { timeout: 5000 }, () => {
afterEach(async () => {
  const pid = trying.pid();
  if (pid && process.platform !== 'win32') process.kill(pid, 'SIGCONT');
  await directly((client) => client.query('select pg_terminate_backend(pid) from pg_stat_activity where state = $1', ['idle in transaction']));
});

test('an answer that does not come is given up, and the next question is answered', async () => {
  await directly(async (client) => {
    await client.query('begin');
    await client.query('lock table greeting in access exclusive mode');
    const began = Date.now();
    await assert.rejects(records.readGreeting(), /timeout/);
    assert.ok(Date.now() - began < 3000);
    await client.query('rollback');
  });
  assert.equal(await records.readGreeting(), 'Hello.');
});

test('a connection that does not come is given up', { skip: process.platform === 'win32' }, async () => {
  const pid = trying.pid();
  assert.ok(pid);
  const other = openRecords(trying.address, { onLost: () => undefined, connectLimit: 500, askLimit: 500 });
  process.kill(pid, 'SIGSTOP');   // it is there, and says nothing
  try {
    const began = Date.now();
    await assert.rejects(other.readGreeting(), /timeout/);
    assert.ok(Date.now() - began < 3000);
  } finally {
    process.kill(pid, 'SIGCONT');
  }
  assert.equal(await other.readGreeting(), 'Hello.');
  await other.close();
});
});

test('the records go away while nobody asks: it is heard, nothing ends, and they are read again when they are back', async () => {
  await records.readGreeting();
  lost.length = 0;
  await trying.away();
  await wait(100);
  assert.ok(lost.length > 0);
  await assert.rejects(records.readGreeting());
  await trying.back();
  assert.equal(await records.readGreeting(), 'Hello.');
});
