import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from 'pg';
import { runChanges, type Change } from '../src/changes.ts';
import { lostSince, pictureOf } from '../src/compare.ts';
import { readingOf } from '../src/safe.ts';
import { startClosedRecords } from './closed-records.ts';

let closed: Awaited<ReturnType<typeof startClosedRecords>>;
before(async () => { closed = await startClosedRecords(); });
after(() => closed?.trying.stop());

const none = { remove: new Set<string>(), rule: new Set<string>() };
const change = (sql: string): Change => ({ number: 5, name: 'x', file: '0005-x.sql', sql, mark: 'x' });
const read = (sql: string) => readingOf(change(sql), none).join('\n');
const RULE = "nullif(current_setting('madav.company', true), '')::uuid";
const NEW = 'create table trying_skill (company uuid not null references company (id), id uuid default gen_random_uuid(), primary key (company, id));';

test('a table is closed off and opened for the role of the app, in these words alone', () => {
  for (const sql of [
    `${NEW} alter table trying_skill enable row level security, force row level security; create policy own_company on trying_skill using (company = ${RULE}); grant select, insert, update, delete on trying_skill to madav_app`,
    `${NEW} ALTER TABLE public.trying_skill ENABLE ROW LEVEL SECURITY; alter table trying_skill force row level security;\ncreate policy "own_company" on public.trying_skill using (company = NULLIF(current_setting('madav.company', true), '')::uuid);\ngrant select on public.trying_skill to madav_app`,
    `create policy again on company using (id = ${RULE})`,
  ]) assert.equal(read(sql), '', sql);
});

test('any other rule, right or role is not known, and refused', () => {
  for (const sql of [
    'create policy p on trying_team using (true)', `create policy p on trying_team using (company = ${RULE} or true)`, `create policy p on trying_team using (not company = ${RULE})`,
    `create policy p on trying_team using (id = ${RULE})`, `create policy p on company using (company = ${RULE})`, 'create policy p on trying_team using (company = company)', 'create policy p on trying_team',
    "create policy p on trying_team using (company = current_setting('madav.company', true)::uuid)", "create policy p on trying_team using (company = nullif(current_setting('madav.other', true), '')::uuid)",
    `create policy p on trying_team for select using (company = ${RULE})`, `create policy p on trying_team to madav_app using (company = ${RULE})`, `create policy p on trying_team as restrictive using (company = ${RULE})`,
    `create policy p on trying_team using (company = ${RULE}) with check (true)`, `create policy p on trying_team with check (company = ${RULE})`,
    'grant all on trying_team to madav_app', 'grant truncate on trying_team to madav_app', 'grant references on trying_team to madav_app', 'grant select on trying_team to public', 'grant select on trying_team to madav_app, public',
    'grant select on trying_team to madav_app with grant option', 'grant select (name) on trying_team to madav_app', 'grant select on all tables in schema public to madav_app', 'grant select on trying_team to madav_shape', 'grant madav_shape to madav_app',
    'revoke select on trying_team from madav_app', 'create role x', 'alter role madav_app superuser', 'drop role madav_app', 'set role madav_app', 'reset role', 'alter table trying_team owner to madav_app',
    "set madav.company = 'x'", "select set_config('madav.company', 'x', false)", 'create view teams as select * from trying_team', 'create view teams with (security_invoker = true) as select * from trying_team',
    'alter default privileges grant select on tables to public', 'security label on table trying_team is \'x\'',
  ]) assert.match(read(sql), /does not know/, sql);
  assert.match(read('grant select on shape_changes to madav_app'), /touches shape_changes/);
});

/** What the look at the records before and after a change says. */
const seen = (sql: string) => closed.meanwhile('select 1', async (client) => {
  const picture = await pictureOf(client);
  await client.query(sql);
  return (await lostSince(picture, client, none, [])).join('\n');
});

test('what closes the companies off is never loosened or taken away: both halves of the check say so', async () => {
  for (const sql of [
    'alter table trying_team disable row level security', 'alter table trying_team no force row level security', 'alter table trying_team enable row level security, disable row level security',
    'drop policy own_company on trying_team', 'drop policy if exists own_company on public.trying_team',
    'alter policy own_company on trying_team using (true)', 'alter policy own_company on trying_team rename to other', `drop policy own_company on trying_team; create policy own_company on trying_team using (company = ${RULE} or true)`,
  ]) {
    assert.match(read(sql), /^it loosens what closes the companies off from each other in trying_team\./, sql);
    assert.match(await seen(sql), /^it loosens what closes the companies off from each other in trying_team\./, sql);
  }
  assert.equal(await seen(`create policy again on trying_team using (company = ${RULE}); grant select on trying_team to madav_app; alter table trying_team add column trying_note text`), '');
});

test('a change that would fill lines of a company fails and says why, instead of passing them by', async () => {
  const client = new Client({ connectionString: closed.trying.address });
  await client.connect();
  try {
    const ran = (await client.query<{ number: number; name: string; mark: string }>('select number, name, mark from shape_changes order by number')).rows.map((line) => ({ ...line, file: `${line.number}`, sql: '' }));
    const fill = { ...change("alter table trying_team add column trying_note text; update trying_team set trying_note = 'x' where trying_note is null"), number: ran.length + 1 };
    await assert.rejects(runChanges(closed.trying.shapeAddress, [...ran, fill]), (fault: Error & { plain?: string }) => /it did not run, and nothing of it is kept\. The role that runs it may not do that: docs\/reference\/companies\.md/.test(fault.message) && /code 42501/.test(fault.plain ?? ''));
    assert.deepEqual((await client.query("select from pg_attribute where attname = 'trying_note'")).rows, []);
  } finally { await client.end(); }
});
