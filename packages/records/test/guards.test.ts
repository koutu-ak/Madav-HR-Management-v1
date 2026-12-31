// What a change to the records may say about guards: a program behind a trigger, which refuses what must never happen to a line.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readChanges, type Change } from '../src/changes.ts';
import { lostSince, pictureOf } from '../src/compare.ts';
import { readingOf } from '../src/safe.ts';
import { connected, startLogRecords } from './log-records.ts';

let started: Awaited<ReturnType<typeof startLogRecords>>;
before(async () => { started = await startLogRecords(); });
after(() => started?.trying.stop());

const none = { remove: new Set<string>(), rule: new Set<string>() };
const read = (sql: string) => readingOf({ number: 9, name: 'x', file: '0009-x.sql', sql, mark: 'x' } satisfies Change, none).join('\n');
const TABLE = 'create table trying_note (id integer primary key, words text);';
const guard = (body: string, before = '') => `${TABLE} create function trying_guard() returns trigger language plpgsql ${before}as $$ ${body} $$; create trigger trying before update or delete on trying_note for each row execute function trying_guard();`;

test('a table gets its guards in the change that makes it', async () => {
  for (const change of await readChanges()) assert.equal(readingOf(change, none).join('\n'), '', change.file);
  assert.equal(read(guard("begin raise exception 'No.' using errcode = '42501'; end")), '');
  assert.equal(read(`${guard("begin insert into trying_note values (1, 'x'); update public.trying_note set words = 'y'; delete from trying_note; perform_count := 1; return new; end")} alter table trying_note enable always trigger trying`), '');
});

test('a guard writes nowhere else, asks for nothing it is not known to need, and never comes to an older table', () => {
  for (const sql of [
    guard("begin delete from greeting; return new; end"), guard("begin insert into greeting (words) values ('x'); return new; end"), guard("begin update greeting set words = 'x'; return new; end"), guard("begin update only greeting set words = 'x'; return new; end"),
    guard("begin execute 'drop table greeting'; return new; end"), guard('begin perform pg_sleep(9); return new; end'), guard('begin truncate greeting; return new; end'), guard("begin new.words := set_config('madav.company', 'x', true); return new; end"),
    guard("begin new.words := pg_read_file('x'); return new; end"), guard('begin new.words := "pg_read_file"(\'x\'); return new; end'), guard('begin drop table greeting; return new; end'), guard('begin loop end loop; end'),
    guard('begin return new; end', 'security definer '), guard('begin return new; end', "set search_path = 'x' "),
    `${TABLE} create or replace function log_stays() returns trigger language plpgsql as $$ begin return new; end $$`, `${TABLE} create function f() returns integer language sql as $$ select 1 $$`,
    "create function f() returns trigger language plpgsql as 'begin return new; end'", 'create trigger t before insert on greeting for each row execute function log_stays()', `${TABLE} create trigger t before insert on trying_note for each row execute function log_stays('x')`,
    `${TABLE} create trigger t instead of insert on trying_note for each row execute function log_stays()`, 'alter table log disable trigger goes', 'alter table log enable trigger goes', 'alter table log enable replica trigger goes', 'drop trigger goes on log', 'drop function log_goes()', 'drop function log_goes() cascade',
    'alter trigger goes on log rename to stays_not', 'alter function log_goes() rename to x',
  ]) assert.match(read(sql), /does not know/, sql);
});

test('a guard that is taken away, put to sleep or changed is found when the change has run', async () => {
  const seen = (sql: string) => connected(started.trying.address, async (client) => {
    const picture = await pictureOf(client);
    await client.query('begin');
    await client.query(sql);
    try { return (await lostSince(picture, client, none, [])).join('\n'); } finally { await client.query('rollback'); }
  });
  for (const sql of [
    'drop trigger goes on log', 'alter table log disable trigger goes', 'alter table log enable trigger goes', 'drop function log_goes() cascade',
    "create or replace function log_goes() returns trigger language plpgsql as $$ begin return null; end $$", 'drop trigger adds on log; create trigger adds after insert on log for each row execute function log_adds()',
  ]) assert.match(await seen(sql), /^it takes away or changes a guard of log, which refuses/, sql);
  assert.equal(await seen('create table trying_note (id integer); create trigger more before update on log for each statement execute function log_stays()'), '');
});
