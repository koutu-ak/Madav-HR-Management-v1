import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import type { Change } from '../src/changes.ts';
import { emptyIn, lostSince, pictureOf } from '../src/compare.ts';
import { allowedIn, fillsOf, readingOf, type Allowed } from '../src/safe.ts';
import { startDatabases } from './databases.ts';

let databases: Awaited<ReturnType<typeof startDatabases>>;
before(async () => { databases = await startDatabases(); });
after(() => databases?.stop());

const SHAPE = `create table company (id integer primary key, name text not null);
  create table person (id integer primary key, name text not null, code varchar(10), pay numeric(8,2), phone text, company integer references company (id));
  insert into company values (1, 'Lotus');
  insert into person values (1, 'Amina', 'A1', 10.5, null, 1), (2, 'Bo', 'B2', 20, '123', 1), (3, 'Bo', null, null, null, null);`;
const change = (number: number, sql: string): Change => ({ number, name: 'x', file: `000${number}-x.sql`, sql, mark: '' });
const allow = (remove: string[] = [], rule: string[] = []): Allowed => ({ remove: new Set(remove), rule: new Set(rule) });

/** What each half of the check says: the reading of the text, and the look at filled records before and after. */
async function both(sql: string, allowed = allow()): Promise<{ read: string; seen: string }> {
  const { address } = await databases.empty();
  const client = new Client({ connectionString: address });
  await client.connect();
  try {
    await client.query(SHAPE);
    const picture = await pictureOf(client);
    let seen: string;
    try { await client.query(sql); seen = (await lostSince(picture, client, allowed, fillsOf(change(2, sql)))).join('\n'); } catch (fault) { seen = `It did not run: ${String(fault)}`; }
    return { read: readingOf(change(2, sql), allowed).join('\n'), seen };
  } finally { await client.end(); }
}

const lost: [string, string, RegExp, RegExp][] = [
  ['a table is dropped', 'drop table person', /removes the table person/, /removes the table person/],
  ['a column is dropped', 'alter table person add column a text, drop column phone', /removes the column person\.phone, with everything/, /removes the column person\.phone/],
  ['a table gets another name', 'alter table person rename to people', /another name/, /removes the table person/],
  ['a column gets another name', 'alter table public.person rename phone to mobile', /another name/, /removes the column person\.phone/],
  ['a type is written over', 'alter table person alter column phone type integer using phone::integer', /another form/, /"integer" where it was "text"/],
  ['lines are deleted', "delete from person where name = 'Bo'", /deletes lines/, /what stood in person\.id .* not all there/],
  ['lines are deleted on the way', "with gone as (delete from person where phone = '123' returning *) insert into company select id + 10, name from gone", /deletes lines/, /not all there/],
  ['a table is emptied', 'truncate person', /empties a table/, /not all there/],
  ['a table is made anew', 'drop table person; create table person (id integer, name text, code varchar(10), pay numeric(8,2), phone text, company integer)', /removes the table person/, /not all there/],
  ['a column is written over', "update person set phone = '1'", /writes over person\.phone/, /what stood in person\.phone before/],
  ['a column is emptied', 'update person set phone = null', /writes over person\.phone/, /what stood in person\.phone before/],
  ['a line is written over on the way in', "insert into company values (1, 'Other') on conflict (id) do update set name = excluded.name", /writes over lines/, /what stood in company\.name before/],
  ['a column may no longer be empty', "update person set phone = '0' where phone is null; alter table person alter phone set not null", /new rule for lines that person has/, /new rule for lines that person has/],
  ['a rule older lines may break', "alter table person add constraint short check (length(name) < 100)", /new rule/, /new rule/],
  ['a rule for new lines alone, which still stops who changes an older one', 'alter table person add constraint short check (length(name) < 3) not valid', /does not know/, /new rule/],
  ['one of a kind', 'create unique index one_code on person (code)', /new rule/, /new rule/],
  ['one of a kind, worked out', 'create unique index one_code on person (lower(code))', /new rule/, /new rule/],
  ['a line in another table is needed', 'alter table person add foreign key (id) references company (id) not valid', /does not know/, /new rule/],
  ['a line in another table is needed, for an older column', 'create table place (id integer primary key); insert into place values (1); alter table person add foreign key (company) references place (id)', /new rule/, /new rule/],
  ['a new column that has nothing for the older lines', 'alter table person add column grade text not null', /nothing for person\.grade/, /It did not run/],
  ['the same for every older line, where each needs its own', "alter table person add column badge text default 'x' unique", /every line that is there already gets its person\.badge by itself/, /It did not run/],
  ['one of a kind, worked out from what is there', 'alter table person add column low text generated always as (lower(phone)) stored unique', /new rule/, /new rule/],
  ['a check on what is worked out from what is there', 'alter table person add column low text generated always as (lower(name)) stored check (length(low) < 100)', /new rule/, /new rule/],
  ['what is worked out may not be empty', 'alter table person add column low text generated always as (lower(name)) stored not null', /new rule/, /new rule/],
  ['a check of a new column that looks at an older one', "alter table person add column badge text check (badge <> name)", /new rule/, /new rule/],
];
for (const [what, sql, read, seen] of lost) {
  test(`refused by both halves of the check: ${what}`, async () => {
    const said = await both(sql);
    assert.match(said.read, read);
    assert.match(said.seen, seen);
  });
}

test('a narrower type is refused when the change has run, and a wider one is not', async () => {
  for (const [column, type] of [['code', 'varchar(5)'], ['pay', 'numeric(8,1)'], ['pay', 'numeric(8,3)'], ['pay', 'integer'], ['id', 'smallint'], ['name', 'varchar(50)']]) {
    assert.match((await both(`alter table person alter column ${column} type ${type}`)).seen, new RegExp(`it makes person\\.${column} `), type);
  }
  for (const [column, type] of [['code', 'varchar(20)'], ['code', 'text'], ['pay', 'numeric(12,4)'], ['pay', 'numeric'], ['id', 'bigint']]) {
    assert.deepEqual(await both(`alter table person alter column ${column} type ${type}`), { read: '', seen: '' }, type);
  }
});

test('what the reading alone does not know is refused, and what the look alone would miss is read', async () => {
  for (const sql of ['select setval(1)', "do $$ begin delete from person; end $$", 'create function f() returns void language sql as $$ delete from person $$', 'set lock_timeout = 0', 'alter table person set schema x', 'merge into person using company on true when matched then delete',
    "create table t as with a as (update person set phone = '' where id = 99 returning id) select id from a",
    "update person set phone = c.phone from company c where person.company = c.id and c.phone is null",
    "update person set phone = '' where phone is null returning id",
    "update person p set phone = '' where p.phone is null", "update only person set phone = '' where phone is null",
    "update person set (phone, name) = ('', '') where phone is null",
    "update person set phone = (select name from company) where phone is null",
    "update person set phone = query_to_xml('delete', true, true, '') where phone is null",
    "insert into company select id + 10, name from person", 'insert into company values (4, (select name from person))',
    'create table t (id integer) inherits (person)', 'create table t (like person)', "create table t (id integer default setval('x', 1))", 'create table t (id no_such_type)',
    'create index concurrently on person (name)', 'create index on person (pg_sleep(1))', 'create index on person ((select 1))',
    'alter table person drop constraint x cascade', 'alter table person add column if not exists phone text', 'alter table person add column x text, set schema y',
    "comment on table person is 'x' delete", 'alter table person alter name drop not null, disable trigger all', 'alter table person drop constraint "Strange name"', 'update U&"person" set phone = null']) {
    assert.match(readingOf(change(2, sql), allow()).join(), /does not know/, sql);
  }
  assert.match(readingOf(change(2, 'alter table person drop column phone cascade'), allow(['person.phone'])).join(), /does not know/);
  assert.deepEqual(await both("delete from person where name = 'nobody in the made-up information'"), { read: 'it deletes lines. What was written down stays, or goes with its whole table or column in two safe goes: docs/reference/records.md.', seen: '' });
});

test('what keeps everything passes both halves', async () => {
  for (const sql of [
    'create table news (id integer generated always as identity primary key, words text not null, by integer not null references person (id)); alter table news add constraint few check (length(words) < 100); create unique index on news (words); insert into news (words, by) values (\'a\', 1), (\'b\', 2) on conflict (words) do nothing; update news set words = \'x\' where id = 1',
    'alter table person add column grade text not null default \'none\' check (grade <> \'\'), add badge uuid not null default gen_random_uuid() unique, add column note text',
    'alter table person add column mobile text; update person set mobile = phone',
    `update public.person set "phone" = coalesce(code, '0') where phone is null`,
    'alter table person alter column name drop not null, alter column phone set default \'\', drop constraint person_company_fkey; create index on person (name); drop index person_name_idx',
    "comment on column person.phone is 'drop table person; delete from person'; -- drop table person",
  ]) {
    assert.deepEqual(await both(sql), { read: '', seen: '' }, sql);
  }
});

test('an empty value is filled only where the change says so exactly', () => {
  for (const where of ['', 'where id = 1', 'where phone is not null', 'where not phone is null', 'where phone is null or id = 1', 'where name is null', 'where phone is null and id = 1',
    'where id between 1 and phone is null', 'where case when id = 1 and phone is null and id = 2 then true end']) {
    assert.match(readingOf(change(2, `update person set phone = '0' ${where}`), allow()).join(), /writes over person\.phone/, where);
  }
  assert.match(readingOf(change(2, "update person set name = 'x', phone = '0' where phone is null"), allow()).join(), /writes over person\.name/);
  assert.match(readingOf(change(2, "alter table person add column f boolean; update person set f = name is distinct from phone, phone = '' where id = 99"), allow()).join(), /does not know/);
  assert.match(readingOf(change(2, "alter table person add column f boolean; update person set f = name = phone, phone = '' where id = 99"), allow()).join(), /writes over person\.phone/);
  assert.match(readingOf(change(2, 'alter table person add column tag text unique; update person set tag = name'), allow()).join(), /fills person\.tag, which has a rule from its first day/);
});

test('no change touches the list of what has run', async () => {
  for (const sql of ["insert into shape_changes values (3, 'x', 'x')", 'alter table shape_changes add column x text', 'comment on table "shape_changes" is \'x\'', 'create index on public.SHAPE_CHANGES (name)', "alter table person add column x text default 'shape_changes'"]) {
    assert.deepEqual(readingOf(change(2, sql), allow()), ["it touches shape_changes, the app's own list of what has run. No change may do that."], sql);
  }
  const { address } = await databases.empty();
  const client = new Client({ connectionString: address });
  await client.connect();
  try {
    await client.query("create table shape_changes (number integer primary key, name text); insert into shape_changes values (1, 'x')");
    const seen = async (sql: string) => {
      const picture = await pictureOf(client);
      await client.query('begin');
      await client.query(sql);
      const reasons = await lostSince(picture, client, allow(), []);
      await client.query('rollback');
      return reasons.length;
    };
    assert.equal(await seen("insert into shape_changes values (2, 'its own line')"), 0);
    for (const sql of ["insert into shape_changes values (2, 'x'), (3, 'x')", "update shape_changes set name = 'y'", 'delete from shape_changes', 'drop table shape_changes', 'alter table shape_changes add column x text', 'alter table shape_changes add check (number < 9)']) {
      assert.equal(await seen(sql), 1, sql);
    }
    assert.deepEqual(emptyIn(await pictureOf(client)), []);
  } finally { await client.end(); }
});

test('a table or a column keeps its name and its type for good, and the reason says what to do', () => {
  assert.match(readingOf(change(2, 'alter table person rename phone to mobile'), allow()).join(), /keeps its name for good\. What people read is the wording in packages\/shared/);
  assert.match(readingOf(change(2, 'alter table person alter phone type integer using phone::integer'), allow()).join(), /The type stays\. What has to be narrower becomes a rule/);
});

test('a column with a limit is not filled from others: a longer line would stop the change', async () => {
  const limited = async (sql: string) => (await both(sql)).seen;
  for (const [column, sql] of [
    ['person.short is "character varying(20)"', 'alter table person add column short varchar(20); update person set short = name'],
    ['person.short is "character varying(20)"', 'alter table person add column short varchar(20) generated always as (name) stored'],
    ['person.part is "numeric(4,2)"', 'alter table person add column part numeric(4,2); update person set part = pay'],
    ['person.code is "character varying(10)"', 'update person set code = name where code is null'],
    ['person.little is "smallint"', 'alter table person add column little smallint; update person set little = id'],
    ['person.many is "integer"', 'alter table person add column many integer generated always as (id * 1000) stored'],
  ] as const) {
    assert.match(await limited(sql), new RegExp(`^it fills ${column.replace(' is ', ', which is ').replace(/[().]/g, '\\$&')}, from other columns\\. .*two safe goes`), sql);
  }
  for (const sql of [
    "alter table person add column short varchar(20); update person set short = 'none'",
    "update person set code = '-' where code is null",
    'alter table person add column long text; update person set long = name',
    'alter table person add column long text generated always as (lower(name)) stored, add column part numeric; update person set part = pay * 2',
    'alter table person add column same integer, add column wide bigint; update person set same = id, wide = id',
  ]) assert.deepEqual(await both(sql), { read: '', seen: '' }, sql);
});

test('two safe goes: the second removes what the first gave up, once that is merged, and nothing else', async () => {
  const first = change(1, '-- first go: remove person.phone, company\nalter table person add column mobile text;');
  const second = change(2, '-- second go: remove person.phone, begun in 0001\nalter table person drop column phone;');
  assert.deepEqual(readingOf(first, allowedIn(first, []).allowed), []);
  const { allowed, wrong } = allowedIn(second, [first]);
  assert.deepEqual(wrong, []);
  assert.deepEqual(await both(second.sql, allowed), { read: '', seen: '' });
  const more = await both('alter table person drop column phone, drop column code', allowed);
  assert.match(more.read, /^it removes the column person\.code[^\n]*$/);
  assert.match(more.seen, /^it removes the column person\.code[^\n]*$/);

  assert.match(allowedIn(second, []).wrong.join(), /no change with that number is merged/);
  assert.match(readingOf(second, allowedIn(second, []).allowed).join(), /removes the column person\.phone/);
  assert.match(allowedIn(change(2, '-- second go: remove person.code, begun in 0001'), [first]).wrong.join(), /0001-x\.sql does not say so/);
  assert.match(allowedIn(change(2, '-- second go: rule person.phone, begun in 0001'), [first]).wrong.join(), /does not say so/);
  assert.match(allowedIn(change(2, '-- second go: remove person.phone'), [first]).wrong.join(), /cannot be read/);
  assert.match(allowedIn(change(2, '--first go remove person.phone'), []).wrong.join(), /cannot be read/);

  const table = allowedIn(change(2, '-- second go: remove company, begun in 0001'), [first]).allowed;
  assert.deepEqual(await both('alter table person drop constraint person_company_fkey; drop table company', table), { read: '', seen: '' });
});

test('two safe goes: a rule for older lines comes with the second', async () => {
  const first = change(1, "-- first go: rule person.phone\nupdate person set phone = '0' where phone is null;");
  const { allowed, wrong } = allowedIn(change(2, '-- second go: rule person.phone, begun in 0001'), [first]);
  assert.deepEqual(wrong, []);
  assert.deepEqual(await both("update person set phone = '0' where phone is null; alter table person alter column phone set not null, add constraint short check (length(phone) < 20)", allowed), { read: '', seen: '' });
  assert.match((await both('create unique index on person (phone, name)', allowed)).seen, /new rule/, 'the other column was never named');
});

test('a table or a column that nothing fills is named', async () => {
  const { address } = await databases.empty();
  const client = new Client({ connectionString: address });
  await client.connect();
  try {
    await client.query("create table a (b text, c text); create table d (e text); insert into a values ('x', null)");
    assert.deepEqual(emptyIn(await pictureOf(client)), ['the column a.c', 'the table d']);
  } finally { await client.end(); }
});

test('a key may move along when it changes where it points to, and nothing else of that kind is known', () => {
  const sql = (more: string) => `create table box (id integer, level integer, above integer, above_level integer, primary key (id), unique (id, level), foreign key (above, above_level) references box (id, level)${more})`;
  for (const more of ['', ' on update cascade', ' on update cascade on delete cascade']) assert.deepEqual(readingOf(change(2, sql(more)), allow()), [], more);
  for (const more of [' on update set null', ' on update restrict', ' on update cascade on update cascade', ' match full']) assert.match(readingOf(change(2, sql(more)), allow()).join(), /does not know/, more);
});
