// The tables that show a line only to who names it: the check lets their rules through in these words alone, and finds whatever loosens them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import { type Change } from '../src/changes.ts';
import { openings, unnamed } from '../src/closed.ts';
import { NAMED_RULES } from '../src/named.ts';
import { readingOf } from '../src/safe.ts';
import { startClosedRecords } from './closed-records.ts';

let closed: Awaited<ReturnType<typeof startClosedRecords>>;
before(async () => { closed = await startClosedRecords(); });
after(() => closed?.trying.stop());

const change = (sql: string): Change => ({ number: 9, name: 'x', file: '0009-x.sql', sql, mark: 'x' });
const read = (sql: string) => readingOf(change(sql), { remove: new Set(), rule: new Set() }).join('\n');
/** What the check of the closed-off tables says after this was done by hand. All of it is taken back. */
const seen = async (sql: string) => {
  const client = new Client({ connectionString: closed.trying.address });
  await client.connect();
  try {
    await client.query('begin');
    await client.query(sql);
    return [...await openings(client), ...(await unnamed(client)).map((name) => `${name} is not named`)].join('\n');
  } finally { await client.query('rollback'); await client.end(); }
};

const plain = Object.entries(NAMED_RULES);

test('each of these tables has its own rules, word for word, and none of another', () => {
  for (const [table, { sees, goes }] of plain) {
    assert.equal(read(`create policy again on ${table} using (${sees})`), '', table);
    if (goes) assert.equal(read(`create policy again on ${table} for delete using (${goes})`), '', table);
    for (const other of ['true', `${sees} or true`, "company = nullif(current_setting('madav.company', true), '')::uuid", ...(goes ? [goes] : []), ...plain.filter(([name, rule]) => name !== table && rule.sees !== sees).map(([, rule]) => rule.sees)]) {
      assert.match(read(`create policy again on ${table} using (${other})`), /does not know/, `${table}: ${other}`);
    }
    for (const other of ['true', sees, ...plain.flatMap(([, rule]) => (rule.goes && rule.goes !== goes ? [rule.goes] : []))]) assert.match(read(`create policy again on ${table} for delete using (${other})`), /does not know/, `${table}, for taking out: ${other}`);
    for (const what of ['select', 'insert', 'update', 'all']) assert.match(read(`create policy again on ${table} for ${what} using (${goes ?? sees})`), /does not know/, `${table}: for ${what}`);
    assert.match(read(`create policy again on trying_team using (${sees})`), /does not know/, 'no other table may take it');
  }
});

test('whatever opens one of them is found: the switch, its force, another rule, one more rule, and a column more', async () => {
  assert.equal(await seen('select 1'), '');
  for (const [table, { goes }] of plain) {
    for (const sql of [`alter table ${table} disable row level security`, `alter table ${table} no force row level security`]) assert.match(await seen(sql), new RegExp(`^${table}: row level security is not switched on and forced`, 'm'), sql);
    for (const sql of [
      `create policy more on ${table} using (true)`, `create policy more on ${table} for select using (true)`, `create policy more on ${table} for delete using (true)`, `create policy more on ${table} as restrictive using (true)`, `alter policy named on ${table} using (true)`,
      `drop policy named on ${table}`, `alter policy named on ${table} to madav_app`, ...(goes ? [`alter policy run_out on ${table} using (true)`, `drop policy run_out on ${table}`] : []),
    ]) assert.match(await seen(sql), new RegExp(`^${table}: it shows more than the lines of the one that is named`, 'm'), sql);
    assert.match(await seen(`alter table ${table} add column trying_note text`), new RegExp(`${table}\\.trying_note is not named`));
    assert.match(await seen(`grant truncate on ${table} to madav_app`), new RegExp(`^${table}: .*truncate`, 'm'));
  }
});

test('a table that holds the key of an account and can be listed is found, whatever the column is called', async () => {
  for (const [sql, table, column] of [
    ['alter table fault add column account uuid', 'fault', 'account'],
    ['alter table sign_in_tries add column whose uuid references account (id)', 'sign_in_tries', 'whose'],
  ] as const) assert.match(await seen(sql), new RegExp(`^${table}: "${column}" holds the key of an account, and this table can be listed`, 'm'), sql);
  // In a table of a company it is closed off with it.
  assert.doesNotMatch(await seen('create table trying_x (company uuid not null references company (id), id uuid, account uuid references account (id), primary key (company, id))'), /holds the key of an account/);
});

test('the program of a guard names an account for this transaction, and sets or asks nothing else of the connection', () => {
  const guard = (line: string) => read(`create table trying_x (id uuid); create function f() returns trigger language plpgsql as $$ declare named text; begin ${line}; return null; end $$; create trigger g after insert on trying_x for each row execute function f()`);
  for (const right of ["named := set_config('madav.account', new.id::text, true)", "named := current_setting('madav.account', true)", "named := set_config('madav.account', coalesce(named, ''), true)"]) assert.equal(guard(right), '', right);
  for (const wrong of ["named := set_config('madav.company', new.id::text, true)", "named := set_config('madav.account', new.id::text, false)", "named := set_config('madav.account', new.id::text)", "named := set_config('role', 'x', true)", "named := set_config(new.id::text, 'x', true)", "named := current_setting('madav.company', true)", "named := current_setting(named, true)"]) {
    assert.match(guard(wrong), /the check does not know "(set_config|current_setting)"/, wrong);
  }
});
