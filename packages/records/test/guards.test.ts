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
  assert.equal(read(`${guard("begin insert into trying_note values (1, 'x'); update public.trying_note set words = 'y'; delete from trying_note; new.words := 'x'; return new; end")} alter table trying_note enable always trigger trying`), '');
});

test('a guard writes nowhere else, asks for nothing it is not known to need, and never comes to an older table', () => {
  for (const sql of [
    guard("begin delete from greeting; return new; end"), guard("begin insert into greeting (words) values ('x'); return new; end"), guard("begin update greeting set words = 'x'; return new; end"), guard("begin update only greeting set words = 'x'; return new; end"),
    guard("begin execute 'drop table greeting'; return new; end"), guard('begin perform pg_sleep(9); return new; end'), guard('begin truncate greeting; return new; end'), guard("begin new.words := set_config('madav.company', 'x', true); return new; end"),
    guard("begin new.words := pg_read_file('x'); return new; end"), guard('begin new.words := "pg_read_file"(\'x\'); return new; end'), guard('begin drop table greeting; return new; end'), guard('begin loop end loop; end'),
    guard("begin do 'begin delete from greeting; end'; return new; end"), guard("begin do $x$ begin truncate greeting; end $x$; return new; end"), guard("begin set local madav.company = 'x'; return new; end"), guard("begin set madav.company to 'x'; return new; end"), guard('begin reset all; return new; end'),
    guard("begin if true then set local madav.company = 'x'; end if; return new; end"), guard("begin if true then return new; else do 'x'; end if; end"), guard("begin if case when true then false else true end then do 'x'; end if; return new; end"),
    guard('begin select words into new.words from greeting; return new; end'), guard('begin select g.words into new.words from trying_note, greeting g; return new; end'), guard('begin select g.words into new.words from trying_note n, greeting g; return new; end'), guard('begin select g.words into new.words from trying_note join greeting g on true; return new; end'),
    guard('begin select g.words into new.words from trying_note as n, greeting g; return new; end'), guard('begin select g.words into new.words from trying_note n(a, b), greeting g; return new; end'), guard('begin select g.words into new.words from trying_note n join trying_note m on n.id = m.id, greeting g; return new; end'),
    guard('begin select g.words into new.words from trying_note n cross join public.greeting g; return new; end'), guard('begin select x into new.words from trying_note join new.greeting on true; return new; end'), guard('begin select x into new.words from new.greeting; return new; end'),
    guard('begin select x into new.words from trying_note.greeting; return new; end'), guard('begin insert into trying_note.greeting values (1); return new; end'), guard('begin if exists (select from trying_note as n, greeting) then return new; end if; end'), guard('begin delete from trying_note where id in (select 1 from trying_note a natural join greeting); return new; end'),
    guard('begin new.words := (table greeting); return new; end'), guard('begin delete from trying_note using greeting; return new; end'), guard('begin update trying_note set words = g.words from greeting g; return new; end'), guard('begin select * into new from (select 1) x, greeting; return new; end'),
    guard("begin insert into trying_note table greeting; return new; end"), guard('begin insert into trying_note values (1) on conflict (id) do update set words = 1; return new; end'), guard("begin return new; exception when others then return new; end"), guard('begin null; end'), guard('begin raise notice \'x\'; return new; end'),
    guard("begin for i in 1..9 loop return new; end loop; end"), guard("begin while true loop return new; end loop; end"), guard("declare x text := pg_read_file('x'); begin return new; end"), guard('declare x cursor for select * from greeting; begin return new; end'), guard('begin lock table greeting; return new; end'), guard("begin notify x; return new; end"), guard('begin get diagnostics x = row_count; return new; end'),
    guard('begin return new; end', 'security definer '), guard('begin return new; end', "set search_path = 'x' "),
    `${TABLE} create or replace function log_stays() returns trigger language plpgsql as $$ begin return new; end $$`, `${TABLE} create function f() returns integer language sql as $$ select 1 $$`,
    "create function f() returns trigger language plpgsql as 'begin return new; end'", 'create trigger t before insert on greeting for each row execute function log_stays()', `${TABLE} create trigger t before insert on trying_note for each row execute function log_stays('x')`,
    `${TABLE} create trigger t instead of insert on trying_note for each row execute function log_stays()`, 'alter table log disable trigger goes', 'alter table log enable trigger goes', 'alter table log enable replica trigger goes', 'drop trigger goes on log', 'drop function log_goes()', 'drop function log_goes() cascade',
    'alter trigger goes on log rename to stays_not', 'alter function log_goes() rename to x',
  ]) assert.match(read(sql), /does not know/, sql);
});

test('a "from" that names no table is no table: the guard of a history passes, and none of them opens an older table', () => {
  for (const right of [
    'if old.words is distinct from new.words then insert into trying_note values (2, old.words); end if; return new;', 'if old.words is not distinct from new.words then return null; end if; return new;', 'if (old.words, old.id) is distinct from (new.words, new.id) then return null; end if; return new;',
    'new.id := extract(epoch from new.at); return new;', "new.id := extract('epoch' from (new.at)); return new;", "new.words := trim(both 'x' from new.words); return new;", 'new.words := trim(from lower(new.words)); return new;',
    'select distinct a.words into new.words from trying_note a where a.words is distinct from new.words; return new;',
  ]) assert.equal(read(guard(`begin ${right} end`)), '', right);
  for (const [wrong, word] of [
    ['new.words := substring(new.words from 2); return new;', 'substring'], ['if old.words is distinct from (select words from greeting) then return null; end if; return new;', 'greeting'], ['new.id := extract(epoch from (select words from greeting)); return new;', 'greeting'],
    ['new.words := trim(both from (select words from greeting)); return new;', 'greeting'], ['select distinct from greeting; return new;', 'greeting'], ['select not distinct from greeting; return new;', 'greeting'], ['select words into new.words from trying_note a, greeting where a.words is distinct from new.words; return new;', 'greeting'],
    ['select trim(a.words) into new.words from greeting a; return new;', 'greeting'], ['select extract(epoch from now()) into new.id from greeting; return new;', 'greeting'], ['select a.id is distinct from b.id into new.id from trying_note a join greeting b on true; return new;', 'greeting'],
  ] as const) assert.match(read(guard(`begin ${wrong} end`)), new RegExp(`does not know "${word}"`), wrong);
});

test('a guard that is refused is told at which word', () => {
  for (const [body, word] of [
    ["begin do 'x'; return new; end", 'do'], ["begin set local madav.company = 'x'; return new; end", 'set'], ["begin new.words := pg_read_file('x'); return new; end", 'pg_read_file'], ['begin select words into new.words from greeting; return new; end', 'greeting'],
    ['begin select 1 into new.id from trying_note as n, greeting; return new; end', 'greeting'], ['begin delete from company; return new; end', 'company'], ['begin if true then truncate greeting; end if; return new; end', 'truncate'], ['begin new.words := "strange"; return new; end', 'strange'],
    ['begin null; end', 'null'], ["declare x text := pg_read_file('x'); begin return new; end", 'pg_read_file'],
  ] as const) assert.match(read(guard(body)), new RegExp(`does not know "${word}" at its place in the program of the guard trying_guard\\.`), body);
  assert.equal(read(guard('begin select a.words into new.words from trying_note a join public.trying_note as b on a.id = b.id where a.id in (1, 2) order by a.id, b.id; return new; end')), '', 'its own table, twice');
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
