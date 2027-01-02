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

test('each of these tables has its one rule, word for word, and none of another', () => {
  for (const [table, rule] of Object.entries(NAMED_RULES)) {
    assert.equal(read(`create policy again on ${table} using (${rule})`), '', table);
    for (const other of ['true', `${rule} or true`, "company = nullif(current_setting('madav.company', true), '')::uuid", ...Object.entries(NAMED_RULES).filter(([name]) => name !== table).map(([, one]) => one)]) {
      assert.match(read(`create policy again on ${table} using (${other})`), /does not know/, `${table}: ${other}`);
    }
    assert.match(read(`create policy again on trying_team using (${rule})`), /does not know/, 'no other table may take it');
  }
});

test('whatever opens one of them is found: the switch, its force, another rule, one more rule, and a column more', async () => {
  assert.equal(await seen('select 1'), '');
  for (const table of Object.keys(NAMED_RULES)) {
    for (const sql of [`alter table ${table} disable row level security`, `alter table ${table} no force row level security`]) assert.match(await seen(sql), new RegExp(`^${table}: row level security is not switched on and forced`, 'm'), sql);
    for (const sql of [`create policy more on ${table} using (true)`, `create policy more on ${table} as restrictive using (true)`, `alter policy named on ${table} using (true)`, `drop policy named on ${table}`, `alter policy named on ${table} to madav_app`]) {
      assert.match(await seen(sql), new RegExp(`^${table}: it shows more than the lines of the one that is named`, 'm'), sql);
    }
    assert.match(await seen(`alter table ${table} add column trying_note text`), new RegExp(`${table}\\.trying_note is not named`));
    assert.match(await seen(`grant truncate on ${table} to madav_app`), new RegExp(`^${table}: .*truncate`, 'm'));
  }
});

test('the program of a guard names an account for this transaction, and sets or asks nothing else of the connection', () => {
  const guard = (line: string) => read(`create table trying_x (id uuid); create function f() returns trigger language plpgsql as $$ declare named text; begin ${line}; return null; end $$; create trigger g after insert on trying_x for each row execute function f()`);
  for (const right of ["named := set_config('madav.account', new.id::text, true)", "named := current_setting('madav.account', true)", "named := set_config('madav.account', coalesce(named, ''), true)"]) assert.equal(guard(right), '', right);
  for (const wrong of ["named := set_config('madav.company', new.id::text, true)", "named := set_config('madav.account', new.id::text, false)", "named := set_config('madav.account', new.id::text)", "named := set_config('role', 'x', true)", "named := set_config(new.id::text, 'x', true)", "named := current_setting('madav.company', true)", "named := current_setting(named, true)"]) {
    assert.match(guard(wrong), /the check does not know "(set_config|current_setting)"/, wrong);
  }
});
