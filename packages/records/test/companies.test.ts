import assert from 'node:assert/strict';
import { after, afterEach, before, describe, test } from 'node:test';
import { Pool } from 'pg';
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
      const { rows } = await client.query("select nullif(current_setting('madav.company', true), '') as company, (select count(*)::int from company) + (select count(*)::int from team) as lines");
      assert.deepEqual(rows, [{ company: null, lines: 0 }]);
    }
  } finally { clients.forEach((client) => client.release()); }
});

test('what can be asked without a company is this list, and nothing else', () => {
  // A new one is added here with its reason. Whatever belongs to a company goes through "of".
  const without = {
    of: 'the way to a company',
    stepsAround: 'what the role of the app may do',
    shape: 'the shape is the same for every company', changes: 'the list of the changes to it',
    readGreeting: 'the same words for everybody', changeGreeting: 'the same', addFirstGreeting: 'the same',
    reached: 'whether the records answer at all',
    addFaults: 'notes about the app itself', readFaults: 'the same', raiseAlarm: 'the same', endAlarm: 'the same', readAlarms: 'the same',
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
      await ask('select distinct company from team'), await ask('select * from team where company = $1', [other.id]),
      await ask('select t.id from team t join company c on c.id = t.company where c.name = $1', [other.name]),
      await ask('select count(*)::int as n from place'),
    ]);
    assert.deepEqual(all, [[own], [], [{ company: own.id }], [], [], [{ n: 3 }]]);
  }
});

test('no company is known: nothing is seen and nothing is written, and an empty or strange one is never asked', async () => {
  assert.deepEqual((await pool.query('select (select count(*)::int from company) + (select count(*)::int from place) + (select count(*)::int from team) as n')).rows, [{ n: 0 }]);
  assert.equal((await pool.query("update team set name = 'x'")).rowCount, 0);
  assert.equal((await pool.query('delete from team')).rowCount, 0);
  await assert.rejects(pool.query("insert into place (company, name) values ($1, 'x')", [a.id]), /row-level security/);
  for (const none of ['', 'all', '*', `${a.id} `, undefined, null]) await assert.rejects(within(none as string, (ask) => ask('select * from company')), /No company was named/);
});

test('nothing is written into another company, changed there, taken from there or moved there', async () => {
  const before = await closed.trying.directly('select * from team order by id');
  const inA = (sql: string, values: unknown[]) => within(a.id, (ask) => ask(sql, values));
  await assert.rejects(inA("insert into place (company, name) values ($1, 'x')", [b.id]), /row-level security/);
  await assert.rejects(inA('update team set company = $1', [b.id]), /row-level security/);
  for (const sql of ["update team set name = 'x' where company = $1 returning id", 'delete from team where company = $1 returning id']) assert.deepEqual(await inA(sql, [b.id]), []);
  await assert.rejects(inA('truncate team', []), /permission denied/);
  await assert.rejects(inA('alter table team disable row level security', []), /must be owner/);
  await assert.rejects(inA("update company set name = 'x'", []), /permission denied/);
  assert.deepEqual(await closed.trying.directly('select * from team order by id'), before);
});

/** The text of a fault as it came, with everything PostgreSQL puts beside it. */
async function faultOf(work: Promise<unknown>, ...typed: string[]): Promise<string> {
  const fault = await work.then(() => assert.fail('it did not fail'), (one: unknown) => one as Record<string, unknown>);
  return typed.reduce((text, one) => text.replaceAll(one, '…'), JSON.stringify([fault.message, fault.code, fault.detail, fault.hint, fault.constraint, fault.table]));
}

test('a line never points to one of another company, and the fault is the same as for one that never was', async () => {
  const [place] = await closed.trying.directly<{ id: string }>(`select id from place where company = '${b.id}'`);
  assert.ok(place);
  const point = (id: string) => within(a.id, (ask) => ask("insert into team (company, name, place) values ($1, 'x', $2)", [a.id, id]));
  assert.equal(await faultOf(point(place.id), place.id), await faultOf(point(NOBODY), NOBODY));
  // PostgreSQL holds it for the superuser too.
  await assert.rejects(closed.trying.directly(`update team set place = '${place.id}' where company = '${a.id}'`), /team_company_place_fkey/);
});

test('a value another company uses is free, and nothing says that it is used', async () => {
  const name = `${b.name} at home`;
  const add = (company: KeptCompany) => within(company.id, (ask) => ask('insert into place (company, name) values ($1, $2) returning name', [company.id, name]));
  assert.deepEqual(await add(a), [{ name }]);
  await assert.rejects(add(b), /place_company_name_key/);
  await closed.trying.directly(`delete from place where company = '${a.id}' and name = '${name}'`);
});

test('looking for a line of another company is the same work for PostgreSQL as looking for one that never was', async () => {
  const [team] = await closed.trying.directly<{ id: string }>(`select id from team where company = '${b.id}'`);
  assert.ok(team);
  for (const [sql, other] of [['select name from team where id = $1', team.id], ['select name from company where id = $1', b.id]] as const) {
    for (const way of ['enable_seqscan', 'enable_indexscan']) {
      const plan = (id: string) => within(a.id, async (ask) => {
        await ask(`set local ${way} = off`);
        const look = async () => (await ask(`explain (analyze, buffers, costs off, timing off, summary off) ${sql.replace('$1', `'${id}'`)}`)).map((line) => Object.values(line)[0]).join('\n').replaceAll(id, '…');
        await look();   // what PostgreSQL reads for the first time on a connection is not the question's
        return look();
      });
      const [there, never] = [await plan(other), await plan(NOBODY)];
      assert.match(there, /rows=0/);
      assert.equal(there, never, `${sql}, without ${way}`);
    }
  }
});

test('many questions of two companies at once through a small pool, some failing, some broken off: none ever sees the other', { timeout: 60_000 }, async () => {
  const seen = { right: 0, failed: 0 };
  const look = async (own: KeptCompany, ask: Ask) => {
    const lines = await ask<{ whose: string; named: string; name: string }>("select t.company as whose, current_setting('madav.company') as named, c.name from team t join company c on true limit 3");
    assert.equal(lines.length, 3);
    for (const line of lines) assert.deepEqual(line, { whose: own.id, named: own.id, name: own.name });
  };
  const ways: ((own: KeptCompany, other: KeptCompany) => Promise<unknown>)[] = [
    (own) => within(own.id, (ask) => look(own, ask)),
    (own) => within(own.id, async (ask) => { await look(own, ask); await ask('select pg_sleep(0.002)'); await Promise.all([look(own, ask), look(own, ask)]); }),
    async (_own) => { assert.deepEqual((await pool.query('select * from team')).rows, []); },
    // From here on each fails in the middle.
    (own) => within(own.id, async (ask) => { await look(own, ask); await ask('select no_such_thing'); }),
    (own) => within(own.id, async (ask) => { await look(own, ask); throw new Error('the program broke'); }),
    (own, other) => within(own.id, async (ask) => { await look(own, ask); await ask("insert into place (company, name) values ($1, 'x')", [other.id]); }),
    (own) => within(own.id, (ask) => Promise.all([ask('select 1 / 0'), ask('select * from team'), ask('select * from place')])),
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
    await ask("insert into place (company, name) values ($1, 'half')", [a.id]);
    await ask('select 1 / 0').catch(() => undefined);
  }), /Nothing of it is kept/);
  assert.deepEqual(await closed.trying.directly("select * from place where name = 'half'"), []);
});

test('what still asks after its company was left is refused, and never reaches the next one', async () => {
  let kept: Ask | undefined;
  await within(a.id, async (ask) => { kept = ask; });
  await within(b.id, async (ask) => {
    await assert.rejects(kept?.('select * from company') ?? Promise.resolve(), /was left already/);
    assert.deepEqual(await ask('select id, name from company'), [b]);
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
    ['one that owns a single table', 'in role madav_app', 'create table mine (); alter table mine owner to x', /^it owns tables, or belongs to a role that does; it may empty/],
    ['one with a role of PostgreSQL', 'in role madav_app, pg_read_server_files', '', /^it belongs to a role that PostgreSQL made/],
    ['one that may make tables', 'in role madav_app', 'grant create on schema public to x', /^it may make tables$/],
    ['one that may empty a table', 'in role madav_app', 'grant truncate on team to x', /^it may empty tables/],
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
