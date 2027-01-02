import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import { Pool, type PoolClient } from 'pg';
import { askWithin, type Within } from '../src/companies.ts';
import { recordsFault, type Ask } from '../src/faults.ts';
import { openRecords, type KeptCompany, type Records } from '../src/index.ts';
import { asRole } from '../src/trying.ts';
import { startClosedRecords } from './closed-records.ts';

let closed: Awaited<ReturnType<typeof startClosedRecords>>;
let a: KeptCompany;
let b: KeptCompany;
let pool: Pool;
let within: Within;
let records: Records;
const NOBODY = '00000000-0000-4000-8000-000000000000';

before(async () => {
  closed = await startClosedRecords();
  ({ a, b } = closed);
  // Small on purpose: every connection serves both companies, one after the other.
  pool = new Pool({ connectionString: closed.trying.appAddress, max: 2, statement_timeout: 400, query_timeout: 900 });
  pool.on('error', () => undefined);
  within = askWithin(pool);
  records = openRecords(closed.trying.appAddress, { onLost: () => undefined, most: 1 });
});
after(async () => {
  await records?.close();
  await pool?.end();
  await closed?.trying.stop();
});
/** Whatever a test did, no connection of the pool may still know a company, and none sees a line. */
afterEach(async () => {
  const clients = await Promise.all([pool.connect(), pool.connect()]);
  try {
    for (const client of clients) {
      assert.equal(client.getTransactionStatus() ?? 'I', 'I');
      const { rows } = await client.query("select nullif(current_setting('madav.company', true), '') as company, (select count(*)::int from company) + (select count(*)::int from trying_team) as lines");
      assert.deepEqual(rows, [{ company: null, lines: 0 }]);
    }
  } finally { clients.forEach((client) => client.release()); }
});

test('what can be asked without a company is this list, and nothing else', () => {
  // A new one is added here with its reason. Whatever belongs to a company goes through "of".
  const without = {
    of: 'the way to a company',
    stepsAround: 'what the role of the app may do', mayMakeTemporary: 'the same',
    readyRole: 'makes that role, where nobody does it by hand', kind: 'whether these are the records of a trial', day: 'which day it is for the app, the same for every company',
    shape: 'the shape is the same for every company', changes: 'the list of the changes to it',
    readGreeting: 'the same words for everybody', changeGreeting: 'the same', addFirstGreeting: 'the same',
    reached: 'whether the records answer at all',
    addFaults: 'notes about the app itself', readFaults: 'the same', raiseAlarm: 'the same', endAlarm: 'the same', readAlarms: 'the same',
    emails: 'which emails wait, for the one who sends those of all companies. What stands in one is asked within its company',
    signIn: 'who signs in, and who is signed in, before anybody knows for which company',
    setUp: 'an invitation and its answers, before there is a company they could belong to',
    close: 'the end of asking',
  };
  assert.deepEqual(Object.keys(records).sort(), Object.keys(without).sort());
});

test('a company finds itself, and of another one not even its name', async () => {
  assert.deepEqual(await records.of(a.id).readCompany(a.id), a);
  assert.deepEqual(await records.of(b.id).readCompany(b.id), b);
  for (const id of [b.id, b.id.toUpperCase(), NOBODY, 'x', '', `${b.id}' or true --`]) assert.equal(await records.of(a.id).readCompany(id), undefined, id);
});

test('somebody who works for two companies sees one at a time: the company is chosen for each question', async () => {
  const [one, two] = [records.of(a.id), records.of(b.id)];
  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual([await one.readCompany(a.id), await two.readCompany(a.id), await two.readCompany(b.id), await one.readCompany(b.id)], [a, undefined, b, undefined]);
  }
});

test('a fault in the rules asks for all companies, with nothing in the question that says whose: only the one comes', async () => {
  for (const [own, other] of [[a, b], [b, a]] as const) {
    const all = await within(own.id, async (ask) => [
      await ask('select id, name from company'), await ask('select id, name from company where id <> $1', [own.id]),
      await ask('select distinct company from trying_team'), await ask('select * from trying_team where company = $1', [other.id]),
      await ask('select t.id from trying_team t join company c on c.id = t.company where c.name = $1', [other.name]),
      await ask('select count(*)::int as n from trying_place'),
    ]);
    assert.deepEqual(all, [[own], [], [{ company: own.id }], [], [], [{ n: 3 }]]);
  }
});

test('no company is known: nothing is seen and nothing is written, and an empty or strange one is never asked', async () => {
  assert.deepEqual((await pool.query('select (select count(*)::int from company) + (select count(*)::int from trying_place) + (select count(*)::int from trying_team) as n')).rows, [{ n: 0 }]);
  assert.equal((await pool.query("update trying_team set name = 'x'")).rowCount, 0);
  assert.equal((await pool.query('delete from trying_team')).rowCount, 0);
  await assert.rejects(pool.query("insert into trying_place (company, name) values ($1, 'x')", [a.id]), /row-level security/);
  for (const none of ['', 'all', '*', `${a.id} `, undefined, null]) await assert.rejects(within(none as string, (ask) => ask('select * from company')), /No company was named/);
});

test('nothing is written into another company, changed there, taken from there or moved there', async () => {
  const before = await closed.trying.directly('select * from trying_team order by id');
  const inA = (sql: string, values: unknown[]) => within(a.id, (ask) => ask(sql, values));
  await assert.rejects(inA("insert into trying_place (company, name) values ($1, 'x')", [b.id]), /row-level security/);
  await assert.rejects(inA('update trying_team set company = $1', [b.id]), /row-level security/);
  for (const sql of ["update trying_team set name = 'x' where company = $1 returning id", 'delete from trying_team where company = $1 returning id']) assert.deepEqual(await inA(sql, [b.id]), []);
  // Past the front door, which refuses these words, PostgreSQL refuses them too.
  await assert.rejects(pool.query('truncate trying_team'), /permission denied/);
  await assert.rejects(pool.query('alter table trying_team disable row level security'), /must be owner/);
  await assert.rejects(inA("update company set name = 'x'", []), /permission denied/);
  assert.deepEqual(await closed.trying.directly('select * from trying_team order by id'), before);
});

/** The text of a fault as it came, with everything PostgreSQL puts beside it. */
async function faultOf(work: Promise<unknown>, ...typed: string[]): Promise<string> {
  const fault = await work.then(() => assert.fail('it did not fail'), (one: unknown) => one as Record<string, unknown>);
  return typed.reduce((text, one) => text.replaceAll(one, '…'), JSON.stringify([fault.message, fault.code, fault.detail, fault.hint, fault.constraint, fault.table]));
}

test('a line never points to one of another company, and the fault is the same as for one that never was', async () => {
  const [place] = await closed.trying.directly<{ id: string }>(`select id from trying_place where company = '${b.id}'`);
  assert.ok(place);
  const point = (id: string) => within(a.id, (ask) => ask("insert into trying_team (company, name, trying_place) values ($1, 'x', $2)", [a.id, id]));
  assert.equal(await faultOf(point(place.id), place.id), await faultOf(point(NOBODY), NOBODY));
  // PostgreSQL holds it for the superuser too.
  await assert.rejects(closed.trying.directly(`update trying_team set trying_place = '${place.id}' where company = '${a.id}'`), /trying_team_company_trying_place_fkey/);
});

test('a value another company uses is free, and nothing says that it is used', async () => {
  const name = `${b.name} at home`;
  const add = (company: KeptCompany) => within(company.id, (ask) => ask('insert into trying_place (company, name) values ($1, $2) returning name', [company.id, name]));
  assert.deepEqual(await add(a), [{ name }]);
  await assert.rejects(add(b), /trying_place_company_name_key/);
  await closed.trying.directly(`delete from trying_place where company = '${a.id}' and name = '${name}'`);
});

test('looking for a line of another company is the same work for PostgreSQL as looking for one that never was', async () => {
  const [team] = await closed.trying.directly<{ id: string }>(`select id from trying_team where company = '${b.id}'`);
  assert.ok(team);
  const client = await pool.connect();   // the settings for this are not to be had inside the work for a company
  try {
    for (const [sql, other] of [['select name from trying_team where id = $1', team.id], ['select name from company where id = $1', b.id]] as const) {
      for (const way of ['enable_seqscan', 'enable_indexscan']) {
        await client.query(`begin; set local ${way} = off`);
        await client.query("select set_config('madav.company', $1, true)", [a.id]);
        const look = async (id: string) => (await client.query({ text: `explain (analyze, buffers, costs off, timing off, summary off) ${sql.replace('$1', `'${id}'`)}`, rowMode: 'array' })).rows.join('\n').replaceAll(id, '…');
        await look(NOBODY);   // what PostgreSQL reads for the first time on a connection is not the question's
        await look(other);
        const [there, never] = [await look(other), await look(NOBODY)];
        await client.query('rollback');
        assert.match(there, /rows=0/);
        assert.equal(there, never, `${sql}, without ${way}`);
      }
    }
  } finally { client.release(); }
});

test('many questions of two companies at once through a small pool, some failing, some broken off: none ever sees the other', { timeout: 60_000 }, async () => {
  const seen = { right: 0, failed: 0 };
  const look = async (own: KeptCompany, ask: Ask) => {
    const lines = await ask<{ whose: string; name: string }>("select t.company as whose, c.name from trying_team t join company c on true limit 3");
    assert.equal(lines.length, 3);
    for (const line of lines) assert.deepEqual(line, { whose: own.id, name: own.name });
  };
  const ways: ((own: KeptCompany, other: KeptCompany) => Promise<unknown>)[] = [
    (own) => within(own.id, (ask) => look(own, ask)),
    (own) => within(own.id, async (ask) => { await look(own, ask); await ask('select pg_sleep(0.002)'); await Promise.all([look(own, ask), look(own, ask)]); }),
    async (_own) => { assert.deepEqual((await pool.query('select * from trying_team')).rows, []); },
    // From here on each fails in the middle.
    (own) => within(own.id, async (ask) => { await look(own, ask); await ask('select no_such_thing'); }),
    (own) => within(own.id, async (ask) => { await look(own, ask); throw new Error('the program broke'); }),
    (own, other) => within(own.id, async (ask) => { await look(own, ask); await ask("insert into trying_place (company, name) values ($1, 'x')", [other.id]); }),
    (own) => within(own.id, (ask) => Promise.all([ask('select 1 / 0'), ask('select * from trying_team'), ask('select * from trying_place')])),
    (own) => within(own.id, async (ask) => { await look(own, ask); await ask('select pg_terminate_backend(pg_backend_pid())'); }),
  ];
  const fails = (i: number) => i % ways.length > 2;
  await Promise.all(Array.from({ length: 1200 }, async (_, i) => {
    const [own, other] = i % 2 ? [a, b] : [b, a];
    const run = ways[(i * 7 + (i % 2)) % ways.length];
    const at = ways.indexOf(run as typeof ways[number]);
    try { await run?.(own, other); assert.ok(!fails(at)); seen.right += 1; } catch (fault) {
      if (!fails(at) || (fault instanceof assert.AssertionError)) throw fault;
      seen.failed += 1;
    }
  }));
  assert.ok(seen.right > 300 && seen.failed > 500, JSON.stringify(seen));
});

test('an answer that takes too long: the connection is not given to the next one', async () => {
  // Both sides give up at different moments: here PostgreSQL first, and then the program, which hears nothing more.
  await assert.rejects(within(a.id, (ask) => ask('select pg_sleep(2)')), /statement timeout/);
  const impatient = new Pool({ connectionString: closed.trying.appAddress, max: 1, query_timeout: 150 });
  impatient.on('error', () => undefined);
  try {
    const inside = askWithin(impatient);
    await assert.rejects(inside(a.id, (ask) => ask('select pg_sleep(1)')), /timeout/);
    assert.deepEqual(await inside(b.id, (ask) => ask('select id, name from company')), [b]);
  } finally { await impatient.end(); }
});

test('a part that failed and that nobody listened to: nothing is kept, and it is said', async () => {
  await assert.rejects(within(a.id, async (ask) => {
    await ask("insert into trying_place (company, name) values ($1, 'half')", [a.id]);
    await ask('select 1 / 0').catch(() => undefined);
  }), /Nothing of it is kept/);
  assert.deepEqual(await closed.trying.directly("select * from trying_place where name = 'half'"), []);
});

test('what still asks after its company was left is refused, and never reaches the next one', async () => {
  let kept: Ask | undefined;
  await within(a.id, async (ask) => { kept = ask; });
  await within(b.id, async (ask) => {
    await assert.rejects(kept?.('select * from company') ?? Promise.resolve(), /was left already/);
    assert.deepEqual(await ask('select id, name from company'), [b]);
  });
});

describe('the first wall: a question for a company is a select, an insert, an update or a delete, and leaves nothing behind', () => {
  const refused = [
    'create temp table kept as select * from trying_team', 'create temp table company (id uuid)', 'create table kept (id uuid)', 'select * into temp kept from trying_team', 'select * into kept from trying_team',
    'with x as (select 1 as one) select * into kept from x', 'merge into trying_place p using company c on true when matched then do nothing', "alter role madav_app set search_path = 'x'", 'alter role madav_app set madav.company = \'x\'',
    'select pg_advisory_lock(1)', 'select pg_try_advisory_lock_shared(1)', 'select pg_catalog.pg_advisory_unlock_all()', 'select * from pg_temp.kept', 'grant select on trying_team to public', 'drop table trying_team', 'truncate trying_team',
    'commit', 'COMMIT', '/* x */ commit', '-- x\ncommit', 'end', 'rollback', 'abort', 'begin', 'start transaction', 'savepoint x', 'rollback to x', "prepare transaction 'x'", 'prepare x as select 1', 'execute x',
    "set madav.company = 'x'", "set local madav.company = 'x'", 'reset all', 'discard all', 'set role madav_shape', 'do $$ begin perform 1; end $$', 'call x()', 'listen x', 'notify x', 'lock table company',
    'declare x cursor with hold for select 1', 'copy trying_team to stdout', 'explain select 1', 'values (1)', 'table trying_team', '(select 1)', 'vacuum', 'refresh materialized view x',
    "select set_config('madav.company', 'x', false)", `select pg_catalog."set_config"('madav.company', 'x', true)`, 'with x as (select set_config($1, $2, false)) select * from x',
    "select current_setting('madav.company')", "update pg_settings set setting = 'x'", 'select lo_create(0)', 'select * from pg_largeobject',
    'select 1; commit', 'select 1; select 2', '', ';', 'select 1 -- x\rcommit',
  ];
  test('whatever else is refused before it is asked, and nothing of the work is kept', async () => {
    for (const sql of refused) {
      await assert.rejects(within(a.id, async (ask) => { await ask("insert into trying_place (company, name) values ($1, 'refused')", [a.id]); await ask(sql); }), /^Error: This is not asked for a company/, sql);
    }
    assert.deepEqual(await closed.trying.directly("select * from trying_place where name = 'refused'"), []);
  });

  test('what a step needs is asked: many lines at once, one after the other, and a lock for this work alone', async () => {
    const names = Array.from({ length: 2000 }, (_, i) => `Line ${i}`);
    const found = await within(a.id, async (ask) => {
      await ask('select pg_advisory_xact_lock(1)');
      const [{ made } = { made: 0 }] = await ask<{ made: number }>('with new as (insert into trying_team (company, name) select $1, name from unnest($2::text[]) name returning id) select count(*)::int as made from new', [a.id, names]);
      await ask(`update trying_team set name = 'into ' || name where name = any($1)`, [names]);
      // As docs/reference/companies.md writes it for an import: what is there already stays.
      const bring = () => ask('insert into trying_place (company, name) select $1, name from unnest($2::text[]) name on conflict (company, name) do nothing returning name', [a.id, ['Office', 'Brought in']]);
      assert.deepEqual([await bring(), await bring()], [[{ name: 'Brought in' }], []]);
      return [made, (await ask(`with gone as (delete from trying_team where name like 'into Line %' returning 1 as "into") select count(*)::int as n from gone`))[0]];
    });
    assert.deepEqual(found, [2000, { n: 2000 }]);
    await closed.trying.directly("delete from trying_place where name = 'Brought in'");
  });
});

test('the second wall: the role of the app has no right to make temporary tables', async () => {
  await assert.rejects(pool.query('create temp table kept as select 1'), /permission denied to create temporary tables/);
  assert.equal(await records.mayMakeTemporary(), false);
});

describe('the third wall: whatever gets past both is found when the work ends', () => {
  before(() => closed.trying.directly('grant temporary on database postgres to madav_app'));
  after(() => closed.trying.directly('revoke temporary on database postgres from madav_app'));

  /** One connection, so that whoever comes next would get the very same. `raw` asks on it past the front door, as a hidden way would. */
  async function alone(work: (inside: Within, raw: (sql: string) => Promise<unknown[]>, isSame: () => boolean) => Promise<void>) {
    const one = new Pool({ connectionString: closed.trying.appAddress, max: 1, statement_timeout: 4000 });
    let first: PoolClient | undefined;
    let client: PoolClient | undefined;
    one.on('acquire', (now) => { client = now; first ??= now; });
    try { await work(askWithin(one), async (sql) => (await client?.query(sql))?.rows ?? [], () => first === client); } finally { await one.end(); }
  }
  /** What the work leaves, by which way, and what is said of it. */
  const WAYS: [string, string, RegExp][] = [
    ['the transaction, which is over', 'commit', /another transaction/],
    ['the transaction, which is taken back', 'rollback', /another transaction/],
    ['another transaction', 'commit; begin', /another transaction/],
    ['another transaction for the same company', "commit; begin; select set_config('madav.company', '$a', true)", /another transaction/],
    ['another company in no transaction', "commit; select set_config('madav.company', '$b', false)", /another transaction/],
    ['another company for the transaction', "select set_config('madav.company', '$b', true)", /or another company/],
    ['another company for the connection', "select set_config('madav.company', '$b', false)", /or another company/],
    ['its own company for the connection', "select set_config('madav.company', '$a', false)", /: a company/],
    ['a temporary table with its lines', 'create temp table kept as select * from trying_team', /: a temporary table/],
    ['a temporary table that is called as a real one', 'create temp table company (id uuid)', /: a temporary table/],
    ['a cursor with its lines', 'declare kept cursor with hold for select * from trying_team', /: a cursor/],
    ['a lock', 'select pg_advisory_lock(1)', /: a lock/],
    ['an ear for messages', 'listen kept', /: an ear for messages/],
    ['where names are looked for', "select set_config('search_path', 'trying_elsewhere', false)", /: the setting search_path/],
    ['how long a question may take', 'set statement_timeout = 0', /: the setting statement_timeout/],
    ['how a day is written', "set local datestyle = 'German'", /: the setting DateStyle/],
  ];
  for (const [what, way, says] of WAYS) {
    for (const fails of [false, true]) {
      test(`left behind: ${what}${fails ? ', by work that then fails' : ''}`, async () => {
        await alone(async (inside, raw, isSame) => {
          await assert.rejects(inside(a.id, async () => {
            await raw(way.replaceAll('$a', a.id).replaceAll('$b', b.id));
            if (fails) throw new Error('it fails');
          }), fails ? /it fails/ : says);
          // The next work is another company's, and finds a connection as on the first day.
          const seen = await inside(b.id, async (ask) => [await ask('select id, name from company'), await ask('select distinct company from trying_team')]);
          assert.deepEqual(seen, [[b], [{ company: b.id }]]);
          await assert.rejects(raw('select * from kept'), /relation "kept" does not exist/);
          assert.deepEqual(await raw("select current_setting('search_path') as path, current_setting('statement_timeout') as wait, (select count(*)::int from pg_locks where locktype = 'advisory') as locks"), [{ path: '"$user", public', wait: '4s', locks: 0 }]);
          // Where the work fails, PostgreSQL takes back what it can. Only then the connection may serve on.
          const undone = fails && /: (a company|a lock|an ear)/.test(String(says).replaceAll('\\', ''));
          if (!undone || what === 'a lock') assert.equal(isSame(), false, 'the connection is thrown away');
        });
      });
    }
  }

  test('the leak itself: the lines of one company, kept by a function and read by the next company', async () => {
    await closed.trying.directly(`create function trying_way() returns void language plpgsql as $$ begin execute 'create temp table kept as select * from trying_team'; end $$`);
    try {
      await alone(async (inside) => {
        await assert.rejects(inside(a.id, (ask) => ask('select trying_way()')), /left something behind: a temporary table/);
        await assert.rejects(inside(b.id, (ask) => ask('select * from kept')), /relation "kept" does not exist/);
        assert.deepEqual(await inside(b.id, (ask) => ask('select id, name from company')), [b]);
      });
    } finally { await closed.trying.directly('drop function trying_way'); }
  });

  test('work whose fault nobody heard is looked through as well', async () => {
    await alone(async (inside, raw, isSame) => {
      await assert.rejects(inside(a.id, async (ask) => {
        for (const one of ['commit', 'create temp table kept as select 1', 'begin']) await raw(one);
        await ask('select 1 / 0').catch(() => undefined);
      }), /Nothing of it is kept/);
      await assert.rejects(inside(b.id, (ask) => ask('select * from kept')), /relation "kept" does not exist/);
      assert.equal(isSame(), false);
    });
  });

  test('a setting PostgreSQL cannot list is set back, and good work keeps its connection', async () => {
    await alone(async (inside, raw, isSame) => {
      await inside(a.id, async () => { await raw(`select set_config('trying.kept', 'a word of ${a.name}', false)`); });
      await inside(b.id, async () => { assert.deepEqual(await raw("select coalesce(current_setting('trying.kept', true), '') as kept"), [{ kept: '' }]); });
      for (let i = 0; i < 50; i += 1) await inside(i % 2 ? a.id : b.id, (ask) => ask('select 1'));
      assert.equal(isSame(), true);
      assert.deepEqual(await raw("select current_setting('statement_timeout') as wait"), [{ wait: '4s' }]);
    });
  });

  test('a setting that is changed for the whole server is no fault of the work', async () => {
    await alone(async (inside, raw, isSame) => {
      await inside(a.id, (ask) => ask('select 1'));
      await closed.trying.directly("alter system set work_mem = '5MB'");
      try {
        await closed.trying.directly('select pg_reload_conf()');
        for (let i = 0; i < 100 && (await raw("select current_setting('work_mem') as is") as { is: string }[])[0]?.is !== '5MB'; i += 1) await new Promise((next) => { setTimeout(next, 20); });
        for (const own of [a, b, a]) assert.deepEqual(await inside(own.id, (ask) => ask('select id, name from company')), [own]);
        assert.equal(isSame(), true);
      } finally {
        await closed.trying.directly('alter system reset work_mem');
        await closed.trying.directly('select pg_reload_conf()');
      }
    });
  });
});

test('a fault of the program inside a company is not taken for one of the records', async () => {
  const heard = async (work: Promise<unknown>) => recordsFault(await work.then(() => assert.fail(), (fault: unknown) => fault));
  assert.equal(await heard(within(a.id, async () => { throw new Error('the program broke'); })), undefined);
  assert.equal(await heard(within(a.id, (ask) => ask('select 1 / 0'))), 'value-refused');
});

describe('the role that asks', () => {
  /** What it is, what stands behind "create role x login", what else is done, and what is said. */
  const ROLES: [string, string, string, RegExp][] = [
    ['a superuser', 'superuser', '', /^it is a superuser$/],
    ['one that may step around', 'bypassrls in role madav_app', '', /^it may step around row level security \(bypassrls\)$/],
    ['one that could become such a one', 'in role madav_app', 'create role y bypassrls; grant y to x', /^it may step around row level security \(bypassrls\)$/],
    ['one that could become a superuser', 'in role madav_app', 'create role y superuser; grant y to x with inherit false', /^it is a superuser$/],
    ['one that makes roles', 'createrole in role madav_app', '', /^it may make roles/],
    ['one that copies the records', 'replication in role madav_app', '', /^it may make roles, or copy/],
    ['one that belongs to the owner', 'in role madav_app, madav_shape', '', /^it owns tables, or belongs to a role that does; it may make tables; it may empty/],
    ['one that owns a single table', 'in role madav_app', 'create table trying_mine (); alter table trying_mine owner to x', /^it owns tables, or belongs to a role that does; it may empty/],
    ['one with a role of PostgreSQL', 'in role madav_app, pg_read_server_files', '', /^it belongs to a role that PostgreSQL made/],
    ['one that may make tables', 'in role madav_app', 'grant create on schema public to x', /^it may make tables$/],
    ['one that may empty a table', 'in role madav_app', 'grant truncate on trying_team to x', /^it may empty tables/],
    ['one for which a company is named already', 'in role madav_app', "alter role x set madav.company = '00000000-0000-4000-8000-000000000000'", /^a company is named for it already/],
    ['one that was never let in', '', '', /^it does not belong to madav_app/],
  ];
  for (const [what, is, more, says] of ROLES) {
    test(`refused, and said why: ${what}`, async () => {
      await closed.trying.directly(`create role x login password 'for-trying-only' ${is}; ${more}`);
      const other = openRecords(asRole(closed.trying.address, 'x'), { onLost: () => undefined });
      try {
        assert.match((await other.stepsAround()).join('; '), says);
        await assert.rejects(other.of(a.id).readCompany(a.id), /Nothing is asked for a company with a role that could see them all/);
      } finally {
        await other.close();
        await closed.trying.directly('drop owned by x; drop role x; drop role if exists y');
      }
    });
  }

  test('the role of the app, and one with another name that belongs to it, are the right ones', async () => {
    assert.deepEqual(await records.stepsAround(), []);
    await closed.trying.directly("create role x login password 'for-trying-only' in role madav_app");
    const other = openRecords(asRole(closed.trying.address, 'x'), { onLost: () => undefined });
    try {
      assert.deepEqual(await other.stepsAround(), []);
      assert.deepEqual([await other.of(a.id).readCompany(a.id), await other.of(a.id).readCompany(b.id)], [a, undefined]);
    } finally {
      await other.close();
      await closed.trying.directly('drop role x');
    }
  });

  test('it becomes a superuser while the app runs: the very next question for a company is refused', async () => {
    assert.deepEqual(await records.of(a.id).readCompany(a.id), a);
    await closed.trying.directly('alter role madav_app superuser');
    try { await assert.rejects(records.of(a.id).readCompany(a.id), /not closed off from each other/); } finally { await closed.trying.directly('alter role madav_app nosuperuser'); }
    assert.deepEqual(await records.of(a.id).readCompany(a.id), a);
  });
});
