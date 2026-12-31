import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { ChangeFault, openRecords, recordsFault, startTryingRecords, type KeptFault, type Records, type TryingRecords } from '../src/index.ts';

// Made up, and put where a fault can carry it along.
const NAME = 'Amina Example';
const PAY = '84250';

let trying: TryingRecords;
let records: Records;
before(async () => {
  trying = await startTryingRecords();
  records = openRecords(trying.address, { onLost: () => undefined, connectLimit: 1000, askLimit: 1000 });
  await records.shape();
});
after(async () => {
  await records?.close();
  await trying?.stop();
});
beforeEach(() => trying.directly('truncate fault, alarm'));

const at = (time: string) => new Date(`2026-12-31T${time}:00Z`);
const one: KeptFault = { kind: 'records-busy', place: '/api/greeting', number: '482913', count: 1, first: at('10:00'), last: at('10:00') };

test('the same fault again is one note: the count grows, the first time stays and the last one moves on', async () => {
  await records.addFaults([one]);
  await records.addFaults([{ ...one, count: 4, first: at('11:00'), last: at('12:00') }]);
  await records.addFaults([{ ...one, first: at('09:00'), last: at('09:00') }, { ...one, place: 'records', last: at('13:00') }]);
  assert.deepEqual(await records.readFaults(10), [{ ...one, place: 'records', last: at('13:00') }, { ...one, count: 6, first: at('09:00'), last: at('12:00') }]);
  assert.equal((await records.readFaults(1)).length, 1);
});

test('a thousand times at once, from two copies of the app, in any order: two notes with the right counts', async () => {
  const other = openRecords(trying.address, { onLost: () => undefined, connectLimit: 10_000, askLimit: 10_000 });
  const two = { ...one, place: 'records' };
  const patient = openRecords(trying.address, { onLost: () => undefined, connectLimit: 10_000, askLimit: 10_000 });
  try {
    await Promise.all(Array.from({ length: 1000 }, (_, i) => (i % 2 ? other : patient).addFaults(i % 3 ? [one, two] : [two, one])));
  } finally { await other.close(); await patient.close(); }
  assert.deepEqual((await records.readFaults(10)).map(({ count }) => count), [1000, 1000]);
});

test('the records themselves take no note with a text in the place of a kind or a number', async () => {
  for (const wrong of [{ kind: NAME }, { number: PAY }, { number: NAME }, { place: '' }, { place: 'x'.repeat(201) }, { count: 0 }]) {
    await assert.rejects(records.addFaults([one, { ...one, place: 'records', ...wrong }]), JSON.stringify(wrong));
  }
  assert.deepEqual(await records.readFaults(10), [], 'all of them or none');
});

test('an alarm is new once a case, whichever copy asks and also after a new start', async () => {
  const alarm = { kind: 'backup-failed', place: 'records', since: at('10:00') };
  const asked = await Promise.all(Array.from({ length: 8 }, () => records.raiseAlarm(alarm)));
  assert.equal(asked.filter(Boolean).length, 1);
  const later = openRecords(trying.address, { onLost: () => undefined });
  assert.equal(await later.raiseAlarm({ ...alarm, since: at('11:00') }), false);
  await later.close();
  assert.deepEqual(await records.readAlarms(), [alarm]);
  await records.endAlarm(alarm.kind, alarm.place);
  assert.deepEqual(await records.readAlarms(), []);
  assert.equal(await records.raiseAlarm({ ...alarm, since: at('12:00') }), true);
  assert.deepEqual(await records.readAlarms(), [{ ...alarm, since: at('12:00') }]);
});

test('each fault of the records is told by its kind, and one of the program is not taken for theirs', async () => {
  const heard = async (work: Promise<unknown>) => recordsFault(await work.then(() => assert.fail('it did not fail'), (fault: unknown) => fault));
  assert.equal(await heard(records.changeGreeting(NAME.repeat(100))), 'rule-refused');
  assert.equal(await heard(records.addFaults([{ ...one, count: NAME as unknown as number }])), 'value-refused');
  await trying.directly('alter table alarm rename to elsewhere');
  try { assert.equal(await heard(records.readAlarms()), 'question-refused'); } finally { await trying.directly('alter table elsewhere rename to alarm'); }
  await trying.away();
  try {
    assert.equal(await heard(records.readGreeting()), 'records-away');
    assert.equal(await heard(records.shape()), 'records-away');
  } finally { await trying.back(); }
  assert.equal(recordsFault(new Error(NAME)), undefined);
  assert.equal(recordsFault(undefined), undefined);
  assert.equal(recordsFault(new ChangeFault('0002-x.sql', 'it is wrong.')), 'change-refused');
});

test('what may be written down about a change that failed has none of the words of PostgreSQL', async () => {
  const other = openRecords(trying.address, { onLost: () => undefined });
  await trying.directly(`drop table fault; delete from shape_changes where number >= 2; drop table alarm`);
  // The later changes run anew too, whatever they make: so all begins with nothing. What stood there is kept aside.
  await trying.directly('alter schema public rename to trying_before; create schema public');
  await trying.directly(`create table alarm (kind text); insert into alarm values ('${NAME}')`);
  const fault = await other.shape().then(() => assert.fail('it did not fail'), (one: unknown) => one);
  assert.ok(fault instanceof ChangeFault);
  assert.match(fault.message, /relation "alarm" already exists/);
  assert.equal(fault.plain, '0002-faults.sql: it did not run, and nothing of it is kept. PostgreSQL gives it the code 42P07.');
  await trying.directly('drop table alarm');
  await other.shape();
  await other.close();
});
