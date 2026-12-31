import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from 'pg';
import { ChangeFault, listChanges, readChanges, runChanges, type ChangeLimits } from '../src/changes.ts';
import { openRecords } from '../src/index.ts';
import { startDatabases, type Ask } from './databases.ts';

let databases: Awaited<ReturnType<typeof startDatabases>>;
before(async () => { databases = await startDatabases(); });
after(() => databases?.stop());

const PERSON = { '0001-person.sql': 'create table person (name text not null);\ninsert into person values (\'Amina\'), (\'Bo\');' };
const read = async (files: Record<string, string>) => readChanges(await databases.folder(files));
const names = (changes: { file: string }[]) => changes.map(({ file }) => file);
const LIST = 'select number, name from shape_changes order by number';

async function listed(address: string, files: Record<string, string>) {
  const client = new Client({ connectionString: address });
  await client.connect();
  try { return await listChanges(client, await read(files)); } finally { await client.end(); }
}

// Whatever waits here for ever is a fault, and is said as one.
describe('the changes', { timeout: 20_000 }, () => {
  test('a field is added: the information from before is still there, complete, and each change runs once', async () => {
    const { address, ask } = await databases.empty();
    assert.deepEqual(names(await runChanges(address, await read(PERSON))), ['0001-person.sql']);
    const more = { ...PERSON, '0002-phone.sql': 'alter table person add column phone text;' };
    assert.deepEqual(names(await runChanges(address, await read(more))), ['0002-phone.sql']);
    assert.deepEqual(await runChanges(address, await read(more)), []);
    assert.deepEqual(await ask('select * from person order by name'), [{ name: 'Amina', phone: null }, { name: 'Bo', phone: null }]);
  });

  test('the list shows which have run, and when, which have not, and what a newer version has added', async () => {
    const { address, ask } = await databases.empty();
    const two = { ...PERSON, '0002-phone.sql': 'alter table person add column phone text;' };
    assert.deepEqual((await listed(address, two)).map(({ ran }) => ran), [undefined, undefined]);
    assert.deepEqual(await ask("select to_regclass('shape_changes') as list"), [{ list: null }], 'looking changes nothing');
    const began = Date.now();
    await runChanges(address, await read(PERSON));
    const [first, second] = await listed(address, two);
    assert.equal(first?.name, 'person');
    assert.ok(first.ran && Math.abs(first.ran.getTime() - began) < 10_000);
    assert.deepEqual(second, { number: 2, name: 'phone', ran: undefined, known: true });
    await runChanges(address, await read(two));
    assert.deepEqual((await listed(address, PERSON)).map(({ number, known }) => [number, known]), [[1, true], [2, false]]);
  });

  test('a change that breaks off in the middle leaves nothing, and those before it stay', async () => {
    const { address, ask } = await databases.empty();
    const files = { ...PERSON, '0002-broken.sql': "alter table person add column phone text;\nupdate person set phone = '1';\nselect no_such_thing();", '0003-later.sql': 'create table later (note text);' };
    await assert.rejects(runChanges(address, await read(files)), (fault) => fault instanceof ChangeFault && fault.file === '0002-broken.sql' && !fault.again && /0002-broken\.sql.*no_such_thing/s.test(fault.message));
    assert.deepEqual(await ask('select * from person order by name'), [{ name: 'Amina' }, { name: 'Bo' }]);
    assert.deepEqual(await ask(LIST), [{ number: 1, name: 'person' }]);
    assert.deepEqual(await ask("select to_regclass('later') as later"), [{ later: null }]);
  });

  test('a change is kept only together with its line in the list', async () => {
    const { address, ask } = await databases.empty();
    const files = { ...PERSON, '0002-phone.sql': 'alter table person add column phone text;\nalter table shape_changes add check (number < 2);' };
    await assert.rejects(runChanges(address, await read(files)), /0002-phone\.sql: it did not run, and nothing of it is kept.*shape_changes/);
    assert.deepEqual(await ask('select * from person limit 1'), [{ name: 'Amina' }]);
    assert.equal((await ask(LIST)).length, 1);
  });

  test('the connection is lost in the middle of a change: nothing of it is kept, and it can run again', async () => {
    const { address, ask } = await databases.empty();
    await runChanges(address, await read(PERSON));
    const slow = { ...PERSON, '0002-slow.sql': 'alter table person add column phone text;\nselect pg_sleep(1);' };
    const running = assert.rejects(runChanges(address, await read(slow)), (fault) => fault instanceof ChangeFault && fault.again);
    await sleeping(ask);
    await ask("select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()");
    await running;
    assert.deepEqual(await ask('select * from person limit 1'), [{ name: 'Amina' }]);
    assert.deepEqual(names(await runChanges(address, await read(slow))), ['0002-slow.sql']);
  });

  test('the app is stopped in the middle of a change: it ends at once, and nothing of the change is kept', async () => {
    const { address, ask } = await databases.empty();
    const stop = new AbortController();
    const running = assert.rejects(runChanges(address, await read({ '0001-slow.sql': 'create table slow (note text);\nselect pg_sleep(1.5);' }), { signal: stop.signal }));
    await sleeping(ask);
    const began = Date.now();
    stop.abort();
    await running;
    assert.ok(Date.now() - began < 1000);
    await wait(1700);   // the change would have ended by now
    assert.deepEqual(await ask("select to_regclass('slow') as slow"), [{ slow: null }]);
  });

  test('several copies start at once: one runs the changes, the others wait and find them done', async () => {
    const { address, ask } = await databases.empty();
    const files = { '0001-person.sql': `${PERSON['0001-person.sql']}\nselect pg_sleep(0.3);`, '0002-more.sql': "insert into person values ('Chen');" };
    const changes = await read(files);
    const ran = await Promise.all(Array.from({ length: 5 }, () => runChanges(address, changes)));
    assert.deepEqual(ran.map((one) => one.length).sort(), [0, 0, 0, 0, 2]);
    assert.deepEqual(await ask('select count(*)::int as people from person'), [{ people: 3 }]);
  });

  test('the wait for another copy has a limit', async () => {
    const { address, ask } = await databases.empty();
    const slow = runChanges(address, await read({ '0001-slow.sql': 'select pg_sleep(1);' }));
    await sleeping(ask);
    const began = Date.now();
    await assert.rejects(runChanges(address, await read(PERSON), { waitLimit: 200 }), /lock timeout/);
    assert.ok(Date.now() - began < 800);
    await slow;
  });

  test('the wait for a table has a limit: the change gives way, nothing of it is kept, and it can run later', async () => {
    const { address, ask } = await databases.empty();
    await runChanges(address, await read(PERSON));
    const more = await read({ ...PERSON, '0002-phone.sql': 'create table phone (note text);\nalter table person add column phone text;' });
    const other = new Client({ connectionString: address });
    await other.connect();
    try {
      await other.query('begin');
      await other.query('select * from person');
      const began = Date.now();
      const running = assert.rejects(runChanges(address, more, { lockLimit: 300 }), (fault) => fault instanceof ChangeFault && fault.again && /0002-phone\.sql.*lock timeout/.test(fault.message));
      await wait(100);
      assert.equal((await ask('select * from person')).length, 2, 'who asks meanwhile gets the answer');
      await running;
      assert.ok(Date.now() - began < 1500);
    } finally { await other.end(); }
    assert.deepEqual(await ask("select to_regclass('phone') as phone"), [{ phone: null }]);
    assert.equal((await runChanges(address, more)).length, 1);
  });

  test('a change that takes too long is ended, and is not tried again by itself', async () => {
    const { address } = await databases.empty();
    const limits: ChangeLimits = { changeLimit: 300 };
    await assert.rejects(runChanges(address, await read({ '0001-slow.sql': 'select pg_sleep(10);' }), limits), (fault) => fault instanceof ChangeFault && !fault.again && /transaction timeout/.test(fault.message));
  });

  test('a change that has run and was edited afterwards is refused by name, and nothing else runs', async () => {
    const { address, ask } = await databases.empty();
    await runChanges(address, await read(PERSON));
    const edited = { '0001-person.sql': `${PERSON['0001-person.sql']}\n-- a word more`, '0002-more.sql': 'create table more (note text);' };
    await assert.rejects(runChanges(address, await read(edited)), /0001-person\.sql: it has run already, and its content is another one now/);
    assert.deepEqual(await ask("select to_regclass('more') as more"), [{ more: null }]);
    const otherLines = { '0001-person.sql': PERSON['0001-person.sql'].replaceAll('\n', '\r\n') };
    assert.deepEqual(await runChanges(address, await read(otherLines)), [], 'a computer that ends its lines another way has edited nothing');
  });

  test('records that are newer than the app are no fault', async () => {
    const { address, ask } = await databases.empty();
    await runChanges(address, await read({ ...PERSON, '0002-phone.sql': 'alter table person add column phone text;' }));
    assert.deepEqual(await runChanges(address, await read(PERSON)), []);
    assert.equal((await ask(LIST)).length, 2);
  });

  test('a number twice, a gap, a strange name, and a change that ends its own transaction are refused by the name of the file', async () => {
    const one = 'select 1;';
    await assert.rejects(read({ '0001-a.sql': one, '0002-b.sql': one, '0002-c.sql': one }), /^ChangeFault: 0002-c\.sql: its number is taken already, by 0002-b\.sql/);
    await assert.rejects(read({ '0001-a.sql': one, '0003-c.sql': one }), /^ChangeFault: 0003-c\.sql: the number before it is missing. The next one is 0002/);
    await assert.rejects(read({ '0002-c.sql': one }), /0002-c\.sql: the number before it is missing/);
    await assert.rejects(read({ '0001-a.sql': one, 'notes.txt': one }), /notes\.txt: its name is not that of a change/);
    await assert.rejects(read({ '0001-a.sql': 'create table a (b text); COMMIT; select 1' }), /0001-a\.sql: it says "commit"/);
    assert.equal((await read({ '0001-a.sql': "comment on table a is 'x; commit;'; -- ; commit;\n/* ; /* commit; */ ; commit; */ select $$ ; commit; $$;" })).length, 1);
  });

  test('a sign that nobody sees, where PostgreSQL ends a comment, is refused before anything runs', async () => {
    await assert.rejects(read({ '0001-a.sql': 'create table a (b text);\n-- x\rcommit;\nselect no_such_thing();' }), /0001-a\.sql: a sign that nobody sees stands in line 2/);
    for (const sign of ['\0', '\v', '\f', '\x1b', '\x7f']) await assert.rejects(read({ '0001-a.sql': `select 1; -- x${sign}commit;` }), /a sign that nobody sees/);
    assert.equal((await read({ '0001-a.sql': 'select 1;\r\n-- a tab\there\r\n' })).length, 1);
  });

  test('records from before the list have the greeting already: it is kept', async () => {
    const { address, ask } = await databases.empty();
    await ask("create table greeting (one boolean primary key default true check (one), words text not null check (length(trim(words)) between 1 and 200)); insert into greeting (words) values ('Mine.')");
    const records = openRecords(address, { onLost: () => undefined });
    try {
      assert.equal((await records.shape())[0], '0001-greeting.sql');
      assert.equal(await records.readGreeting(), 'Mine.');
      assert.ok((await records.changes()).every(({ ran, known }) => ran && known));
    } finally { await records.close(); }
  });
});

async function sleeping(ask: Ask): Promise<void> {
  for (let i = 0; i < 100; i += 1) {
    const [found] = await ask<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event = 'PgSleep'");
    if (found?.n) return;
    await wait(20);
  }
  throw new Error('The change never came to its middle.');
}
