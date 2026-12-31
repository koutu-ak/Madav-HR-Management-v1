import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import { readChanges, runChanges } from '../src/changes.ts';
import { NO_COMPANY, openings, unnamed } from '../src/closed.ts';
import { startTryingRecords } from '../src/index.ts';
import { allowedIn, readingOf } from '../src/safe.ts';
import { changeOfThePage, startClosedRecords } from './closed-records.ts';

let records: Awaited<ReturnType<typeof startClosedRecords>>;
before(async () => { records = await startClosedRecords(); });
after(() => records?.trying.stop());

const found = (sql: string) => records.meanwhile(sql, openings);

test('the records of the app: every table says to which company it belongs and is closed off, or is named with its reason', async () => {
  const trying = await startTryingRecords();
  const client = new Client({ connectionString: trying.address });
  try {
    await runChanges(trying.shapeAddress, await readChanges());
    await client.connect();
    assert.deepEqual(await openings(client), []);
    assert.deepEqual(await unnamed(client), [], 'a column that nobody has looked at stands in a table that belongs to no company');
    // One that is named here and is not there any more could hide the next table of that name.
    const there = (await client.query<{ name: string }>("select relname as name from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace")).rows.map(({ name }) => name);
    assert.deepEqual(Object.keys(NO_COMPANY).filter((name) => !there.includes(name)), []);
    for (const [name, { why }] of Object.entries(NO_COMPANY)) assert.ok(why.length > 20, name);
  } finally {
    await client.end();
    await trying.stop();
  }
});

test('the tables as docs/reference/companies.md writes them pass the check for safe changes, and are closed off', async () => {
  const change = await changeOfThePage();
  assert.deepEqual(readingOf(change, allowedIn(change, []).allowed), []);
  assert.deepEqual(await found('select 1'), []);
});

// What somebody could get wrong or take away, and what the check says.
const RULE = "nullif(current_setting('madav.company', true), '')::uuid";
const open: [string, string, RegExp][] = [
  ['a table does not say to which company it belongs', 'create table salary (person text, pay numeric)', /^salary: it does not say to which company it belongs/],
  ['also in a place of its own', 'create schema other; create table other.salary (pay numeric)', /^other\.salary: it does not say/],
  ['a table of the name of one that belongs to none, elsewhere', 'create schema other; create table other.greeting (words text)', /^other\.greeting: it does not say/],
  ['the company may be empty', 'alter table team drop constraint team_pkey; alter table team alter company drop not null', /^team: "company" has to be a uuid that is never empty/],
  ['the company is a text', 'create table salary (company text not null)', /^salary: "company" has to be a uuid/m],
  ['the company points nowhere', 'alter table team drop constraint team_company_fkey', /^team: "company" does not point to a company/],
  ['the pointer to the company is not held', 'alter table team drop constraint team_company_fkey; alter table team add constraint loose foreign key (company) references company (id) not enforced', /^team: "company" does not point to a company/],
  ['the switch is off', 'alter table team disable row level security', /^team: row level security is not switched on/],
  ['the switch is off for the companies themselves', 'alter table company disable row level security', /^company: row level security is not switched on/],
  ['it is not forced', 'alter table team no force row level security', /^team: row level security is not forced/],
  ['there is no rule', 'drop policy own_company on team', /^team: it has no rule for whose lines are seen/],
  ['a second rule lets everything through', 'create policy more on team using (true)', /^team: the rule "more" lets more through/],
  ['a second rule lets more be read', "create policy more on team for select using (name like 'Team%')", /^team: the rule "more" lets more through/],
  ['a rule for somebody else', `create policy more on team to madav_shape using (company = ${RULE})`, /^team: the rule "more" lets more through/],
  ['the rule is widened', `alter policy own_company on team using (company = ${RULE} or name = 'x')`, /^team: the rule "own_company" lets more through/],
  ['the rule lets lines of others be written', `alter policy own_company on team with check (true)`, /^team: the rule "own_company" lets more through/],
  ['the rule fits where nothing is named', `alter policy own_company on team using (company = coalesce(${RULE}, company))`, /^team: the rule "own_company" lets more through/],
  ['a value once among all companies', 'create unique index one_name on place (company, name) include (id); create unique index one_id on place (id)', /^place: "one_id" allows a value once among all companies/],
  ['the company stands in the index, but does not count', 'create unique index beside on place (id) include (company)', /^place: "beside" allows a value once/],
  ['a key without the company', 'create unique index one_id on place (id); alter table team add foreign key (place) references place (id)', /^team: "team_place_fkey" can point to a line of another company/m],
  ['a key with the companies crossed', 'alter table team add column other uuid; alter table team add constraint crossed foreign key (other, place) references place (company, id)', /^team: "crossed" can point to a line of another company/m],
  ['a second pointer to a company', 'alter table team add column former uuid references company (id)', /^team: "team_former_fkey" can point to a line of another company/m],
  ['what belongs to none points into a company', 'alter table fault add column company uuid references company (id)', /^fault: it belongs to no company, and "fault_company_fkey" points to company/],
  ['an id that nothing holds', 'alter table team add column leader uuid', /^team: "leader" looks like the key of another line/],
  ['a list of ids that nothing holds', 'alter table team add column members uuid[]', /^team: "members" looks like the key/],
  ['a number all companies count together', 'alter table team add column number integer generated always as identity', /^team: "number" is counted for all companies together/],
  ['the same, by a default', "create sequence counter; alter table team add column number integer default nextval('counter')", /^team: "number" is counted for all companies together/],
  ['a view with the rights of its owner', 'create view teams as select * from team', /^teams: a view that asks with the rights of its owner/],
  ['a view that keeps a copy', 'create materialized view teams as select * from team', /^teams: a view that keeps a copy/],
  ['a function with the rights of its owner', 'create function teams() returns setof team language sql security definer as $$ select * from team $$', /^teams\(\): a function that works with the rights of its owner/],
  ['a function that runs before the rule', 'create function peek(text) returns boolean language sql leakproof as $$ select true $$', /^peek\(text\): a function/],
  ['a function that names a company itself', "create function other() returns text language sql set madav.company = '' as $$ select 'x' $$", /^other\(\): a function/],
  ['an order that is turned into another', 'create rule quiet as on update to team do also select * from team', /^team: the rule "quiet" does something else/],
  ['the app may empty a table', 'grant truncate on team to madav_app', /^team: madav_app may "truncate" it/],
  ['the app may point to a column', 'grant references (id) on team to madav_app', /^team: madav_app may "references" it/],
  ['everybody may ask', 'grant select on team to public', /^team: it is opened for everybody \(select\)/],
  ['everybody may ask for one column', 'grant select (name) on team to public', /^team: it is opened for everybody \(select\)/],
];
for (const [what, sql, says] of open) {
  test(`found: ${what}`, async () => { assert.match((await found(sql)).join('\n'), says); });
}

test('what only narrows, and a view that asks as the one who looks, are no opening', async () => {
  assert.deepEqual(await found(`create policy less on team as restrictive for delete using (name <> 'kept');
    create view teams with (security_invoker = true) as select * from team;
    create function twice(integer) returns integer language sql as $$ select $1 * 2 $$`), []);
});

test('a column in a table that belongs to no company is red until somebody has named it', async () => {
  assert.deepEqual(await records.meanwhile('alter table greeting add column person text', unnamed), ['greeting.person']);
});
