// The changes to the shape of the records: numbered files that run once each, in order. How it works: docs/reference/records.md.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, DatabaseError } from 'pg';
import { APP_ROLE } from './companies.ts';
import { hiddenSign, statementsOf } from './statements.ts';

export interface Change {
  number: number;
  name: string;
  /** The name of its file, such as 0001-greeting.sql. */
  file: string;
  sql: string;
  /** What tells its content from any other. */
  mark: string;
}

export interface ListedChange {
  number: number;
  name: string;
  /** When it ran. Not there: it has not run yet. */
  ran?: Date;
  /** False where a newer version of the app ran it, and this one does not have it. */
  known: boolean;
}

/** Why a change did not run. Nothing of it is kept. */
export class ChangeFault extends Error {
  override name = 'ChangeFault';
  readonly file: string;
  /** It can go well later without a new version: a table was busy, or the records went away. */
  readonly again: boolean;
  /** What may be written down: the message without the words of PostgreSQL, which can carry what stands in a line of the records. */
  readonly plain: string;
  constructor(file: string, why: string, { again = false, cause, said }: { again?: boolean; cause?: unknown; said?: string } = {}) {
    super(`${file}: ${why}${said ? ` ${said}` : ''}`, { cause });
    this.file = file;
    this.again = again;
    const code = cause instanceof DatabaseError ? cause.code : undefined;
    this.plain = `${file}: ${why}${code ? ` PostgreSQL gives it the code ${code}.` : ''}`;
  }
}

export interface ChangeLimits {
  /** The longest wait for a connection, in milliseconds. */
  connectLimit?: number;
  /** The longest wait for another copy of the app that runs the changes. */
  waitLimit?: number;
  /** The longest wait for a table others are using. Whoever asks the table meanwhile waits behind, so it is shorter than their own limit. */
  lockLimit?: number;
  /** The longest one change may take. */
  changeLimit?: number;
  /** Breaks it off. Of the change that runs, nothing is kept. */
  signal?: AbortSignal;
}

export const CHANGES = fileURLToPath(new URL('./changes/', import.meta.url));
/** The table that says which change ran, when, and with what content. */
export const LIST = 'shape_changes';
// Any number, as long as it stays the same: every copy of the app asks PostgreSQL for this one lock.
const LOCK = 5_700_057;

/** Reads the files, in order. A number twice, a gap, or a name it cannot read is refused by the name of the file. */
export async function readChanges(folder = CHANGES): Promise<Change[]> {
  const changes: Change[] = [];
  for (const file of (await fs.readdir(folder)).sort()) {
    const [, digits = '', name = ''] = /^(\d{4})-([a-z0-9]+(?:-[a-z0-9]+)*)\.sql$/.exec(file) ?? [];
    if (!digits) throw new ChangeFault(file, 'its name is not that of a change. It is four digits, a line, a name in small letters and .sql, such as 0002-tone-of-the-greeting.sql.');
    const number = Number(digits);
    const last = changes.at(-1);
    if (number === last?.number) throw new ChangeFault(file, `its number is taken already, by ${last.file}. Give the newer one the next free number.`);
    const next = (last?.number ?? 0) + 1;
    if (number !== next) throw new ChangeFault(file, `the number before it is missing. The next one is ${String(next).padStart(4, '0')}.`);
    // The same text is the same change, also where a computer ends its lines another way.
    const sql = (await fs.readFile(path.join(folder, file), 'utf8')).replaceAll('\r\n', '\n');
    const hidden = hiddenSign(sql);
    if (hidden) throw new ChangeFault(file, `a sign that nobody sees stands in ${hidden}. PostgreSQL can end a comment there, and run what follows. Take it out.`);
    // Each runs in one transaction with its line in the list. One that ended it by itself could be kept by half.
    const ends = statementsOf(sql).find(([first]) => first?.kind === 'word' && /^(begin|start|commit|end|rollback|abort|savepoint|release|prepare)$/.test(first.is));
    if (ends) throw new ChangeFault(file, `it says "${ends[0]?.is}". A change is kept whole or not at all, and the app sees to that. Take the line out.`);
    changes.push({ number, name, file, sql, mark: createHash('sha256').update(sql).digest('hex') });
  }
  return changes;
}

interface Line { number: number; name: string; mark: string; ran: Date }

async function readList(client: Pick<Client, 'query'>): Promise<Line[] | undefined> {
  const there = await client.query<{ is: boolean }>('select to_regclass($1) is not null as is', [LIST]);
  if (!there.rows[0]?.is) return undefined;
  return (await client.query<Line>(`select number, name, mark, ran from ${LIST} order by number`)).rows;
}

/** What has run and what has not, and what a newer version of the app has added. Changes nothing. */
export async function listChanges(client: Pick<Client, 'query'>, changes: Change[]): Promise<ListedChange[]> {
  const lines = new Map((await readList(client))?.map((line) => [line.number, line]));
  const ours = changes.map(({ number, name }) => ({ number, name, ran: lines.get(number)?.ran, known: true }));
  const newer = [...lines.values()].filter(({ number }) => number > changes.length);
  return [...ours, ...newer.map(({ number, name, ran }) => ({ number, name, ran, known: false }))];
}

/** Refuses what has run and was edited afterwards. What is missing is given back. Lines of a newer version are no fault. */
function missing(changes: Change[], lines: Line[]): Change[] {
  const ran = new Map(lines.map((line) => [line.number, line]));
  const newest = lines.at(-1)?.number ?? 0;
  return changes.filter((change) => {
    const line = ran.get(change.number);
    if (line && line.mark !== change.mark) throw new ChangeFault(change.file, 'it has run already, and its content is another one now. Bring the old content back, and write what is new as a change of its own.');
    if (!line && change.number < newest) throw new ChangeFault(change.file, 'it has not run, but a later one has. Changes run in order.');
    return !line;
  });
}

/** Runs what is missing, each change whole or not at all, and gives back what it ran. Only one copy of the app does so at a time. */
export async function runChanges(address: string, changes: Change[], limits: ChangeLimits = {}): Promise<Change[]> {
  const { connectLimit = 3000, waitLimit = 60_000, lockLimit = 2000, changeLimit = 60_000, signal } = limits;
  signal?.throwIfAborted();
  const client = new Client({
    connectionString: address,
    keepAlive: true,
    connectionTimeoutMillis: connectLimit,
    // PostgreSQL gives up first and says so. Where not even that arrives, this side gives up a moment later.
    query_timeout: Math.max(waitLimit, changeLimit) + 1000,
  });
  // The question that is under way fails by itself. Without a listener, the whole process would end.
  client.on('error', () => undefined);
  const breakOff = () => { void client.end(); };
  signal?.addEventListener('abort', breakOff);
  const limit = (name: string, value: number) => client.query('select set_config($1, $2, false)', [name, String(value)]);
  try {
    await client.connect();
    // Whoever comes second waits here, and finds the changes done. The lock goes when this connection does, whatever happens.
    await limit('lock_timeout', waitLimit);
    await client.query('select pg_advisory_lock($1)', [LOCK]);
    await limit('lock_timeout', lockLimit);
    await limit('transaction_timeout', changeLimit);
    // The owner of a table is bound by its rule too. With this, a change that would miss lines because of it fails, instead of passing them by.
    await client.query("select set_config('row_security', 'off', false)");
    await mayChange(client, changes);
    let lines = await readList(client);
    if (!lines) {
      await client.query(`create table ${LIST} (
        number integer primary key,
        name text not null,
        mark text not null,
        ran timestamptz not null default clock_timestamp()
      )`);
      lines = [];
    }
    // The app reads the list with its own role, and never writes it. No change may touch this table, so it is opened here.
    await client.query(`do $$ begin
      if exists (select from pg_roles where rolname = '${APP_ROLE}') and not has_table_privilege('${APP_ROLE}', '${LIST}', 'select') then
        grant select on ${LIST} to ${APP_ROLE};
      end if;
    end $$`);
    const now = missing(changes, lines);
    for (const change of now) await runOne(client, change);
    return now;
  } finally {
    signal?.removeEventListener('abort', breakOff);
    await client.end().catch(() => undefined);
  }
}

/**
 * A role that may not change the shape is no fault while nothing is missing. Otherwise what waits is named, and the setting that is missing.
 * The app's own role may read the list as soon as the owner has run the changes once. Where it may not, everything waits from the first change that knows this role.
 */
async function mayChange(client: Client, changes: Change[]): Promise<void> {
  const { rows: [is] } = await client.query<{ may: boolean | null; reads: boolean | null }>(`select
    case when list is null then has_schema_privilege(current_schema(), 'create') else pg_has_role(current_user, (select relowner from pg_class where oid = list), 'usage') end as may,
    has_table_privilege(list, 'select') as reads from to_regclass($1) list`, [LIST]);
  if (is?.may) return;
  const first = is?.reads === false ? changes.findIndex(({ sql }) => sql.includes(`to ${APP_ROLE}`)) : 0;
  const waiting = is?.reads ? missing(changes, await readList(client) ?? []) : changes.slice(Math.max(first, 0));
  const [next, ...more] = waiting.map(({ file }) => file);
  if (!next) return;
  throw new ChangeFault(next, `it has not run${more.length ? `, nor have ${more.join(', ')}` : ''}. The role that asks may not change the shape. The setting SHAPE_DATABASE_URL names the one that may: docs/reference/records.md, "The two roles".`);
}

async function runOne(client: Client, change: Change): Promise<void> {
  try {
    await client.query('begin');
    await client.query(change.sql);
    await client.query(`insert into ${LIST} (number, name, mark) values ($1, $2, $3)`, [change.number, change.name, change.mark]);
    await client.query('commit');
  } catch (cause) {
    await client.query('rollback').catch(() => undefined);
    const said = cause instanceof Error ? cause.message : String(cause);
    // 42501: a right is missing. A change that would fill lines of a company gets the same, instead of silently filling none.
    const why = (cause as { code?: string }).code === '42501' ? ' The role that runs it may not do that: docs/reference/companies.md, "What a new table needs".' : '';
    throw new ChangeFault(change.file, `it did not run, and nothing of it is kept.${why}`, { again: passes(cause), cause, said });
  }
}

/** Whether the same change can go well a moment later. One that is wrong, or takes too long, stays so. */
function passes(cause: unknown): boolean {
  const code = (cause as { code?: string }).code ?? '';
  if (!/^[0-9A-Z]{5}$/.test(code)) return true;   // PostgreSQL did not answer at all
  return /^(08|53|57P|55P03|40001|40P01)/.test(code);
}
