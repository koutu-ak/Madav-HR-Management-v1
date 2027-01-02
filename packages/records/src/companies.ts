// What keeps the companies apart when the records are asked: docs/reference/companies.md.
// PostgreSQL itself refuses, by a rule on each table. Here the company is named, for one transaction and no longer.
import { randomUUID } from 'node:crypto';
import { DatabaseError, type Pool, type PoolClient, type QueryResult } from 'pg';
import { emailRecords, type EmailRecords } from './emails.ts';
import { fromRecords, type Ask } from './faults.ts';
import { logRecords, type LogRecords } from './log.ts';
import { NAMES, namesOf, type Named } from './named.ts';
import { partRecords, type PartRecords } from './parts.ts';
import { settingsRecords, type SettingsRecords } from './settings.ts';
import { entryRecords, type EntryRecords } from './sign-in.ts';
import { hiddenSign, statementsOf } from './statements.ts';

/** The role the tables are opened for. The app asks with it, or with one that belongs to it. It is made by hand, once. */
export const APP_ROLE = 'madav_app';
/** The table of the companies. In every other table that belongs to one, the column of this name says to which. */
export const COMPANY = 'company';
/** The company that is named now, as the rule of each table asks for it. None is named: it is empty, and no line fits. */
export const NAMED_COMPANY = "nullif(current_setting('madav.company', true), '')::uuid";

export interface KeptCompany { id: string; name: string }

/** Everything of one company. Each of these is one transaction, in which that company alone is there. */
export interface CompanyRecords extends LogRecords, EmailRecords, EntryRecords, SettingsRecords, PartRecords {
  /** The company with this key, under the name it has now: that of its main legal company. Undefined: there is none, or it is another one, and nobody can tell which. */
  readCompany(id: string): Promise<KeptCompany | undefined>;
}

/** The form of a key. Anything else is the key of nothing. */
export const isKey = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** What a question for a company may be: it reads and writes lines, and leaves nothing else behind. "with" can only be made of the other four. */
const MAY = ['select', 'insert', 'update', 'delete', 'with'];
/** Functions that would leave something all the same, or name a company. One that is hidden in another is found when the work ends. */
const LEAVE = /set_config|madav\.|pg_settings|pg_temp|pg_(try_)?advisory_(?!xact_)\w*|\blo_\w+|pg_largeobject/i;
/** The texts that were looked at already. They stand in this part and are few, because a value never stands in one. */
const known = new Set<string>();

/** Why this question may not be asked inside the work for a company, or undefined where it may. */
export function refusedInside(sql: string): string | undefined {
  if (known.has(sql)) return undefined;
  const [words, ...more] = statementsOf(sql);
  if (!words || more.length || hiddenSign(sql)) return 'it is not one single question';
  const first = words[0];
  if (first?.kind !== 'word' || !MAY.includes(first.is)) return `it begins with "${first?.is}". It may be a select, an insert, an update or a delete, or a "with" made of these`;
  // "select … into" makes a table. Only behind "insert" the word means something else.
  if (words.some(({ kind, is }, i) => kind === 'word' && is === 'into' && !(words[i - 1]?.kind === 'word' && words[i - 1]?.is === 'insert'))) return 'it makes a new table with "into"';
  const leaves = LEAVE.exec(sql)?.[0];
  if (leaves) return `"${leaves}" stands in it, which could stay on the connection or name a company`;
  if (known.size > 2000) known.clear();
  known.add(sql);
  return undefined;
}

// Work that was told to be kept, and whose answer did not come. Nobody knows then whether it was.
const inDoubt = new WeakSet<object>();
/** Whether the work that ended with this fault may have been kept all the same. For every other fault nothing of it was. */
export const maybeKept = (fault: unknown): boolean => typeof fault === 'object' && fault !== null && inDoubt.has(fault);

/** How a connection was before it was first used for a company: its settings, by one short mark for all of them, and the question that asks for that mark. */
interface AtFirst { settings: string; look: string }
const settingsOf = (names: string) => `(select md5(string_agg(current_setting(name), '|')) from unnest(${names}) name)`;
/** What would stay on the connection. $1: the work is not over, and has to be in its own transaction, with its own company. */
const lookFor = (names: string[]) => `select case
  when $1 and (current_setting('madav.work', true) is distinct from $2 or current_setting('madav.company', true) is distinct from $3) then 'another transaction, or another company'
  when pg_my_temp_schema() <> 0 then 'a temporary table'
  when exists (select from pg_cursors where is_holdable) then 'a cursor'
  when current_user <> session_user then 'another role'
  when ${settingsOf(`array[${names.map((name) => `'${name}'`).join()}]`)} is distinct from $4 then 'settings' end as left`;

/** Asks for one company. Everything `work` asks is kept whole or not at all. `named`: an account or a sign-in that is there too, for this work alone. */
export type Within = <T>(company: string, work: (ask: Ask) => Promise<T>, named?: Named) => Promise<T>;

export function askWithin(pool: Pool): Within {
  // Each connection is looked at once, before it is first asked for a company.
  const bound = new WeakMap<PoolClient, AtFirst>();
  return async (company, work, names) => {
    if (!isKey(company)) throw new Error('No company was named, so nothing is asked.');
    const client = await pool.connect().catch((fault: unknown) => { throw fromRecords(fault); });
    // Lost while it is in use, the question under way fails by itself. Without a listener the whole process would end.
    const lost = () => undefined;
    client.on('error', lost);
    // PostgreSQL did not answer, so nobody knows what the connection still does.
    let silent = false;
    // PostgreSQL refused a question. From then on it answers nothing in this transaction, and keeps nothing of it.
    let refused = false;
    let open = false;
    let began = false;
    let looked = false;
    let failed = false;
    let clean = false;
    /** It was told to be kept, and nobody has said yet whether it is. */
    let doubt = false;
    // One question after the other, also where the work asks several at once.
    let before: Promise<unknown> = Promise.resolve();
    // With a name, PostgreSQL keeps the question ready on the connection. That is for the few of this file that come with every work.
    const tell = <T extends object>(sql: string, values?: unknown[], wanted = () => true, name?: string) => {
      const now = before.then(async () => {
        if (silent || !wanted()) throw new Error('It was not asked any more, because something before it failed.');
        try { return await client.query<T>({ text: sql, values, name }); } catch (fault) {
          if (fault instanceof DatabaseError) refused = true; else silent = true;
          throw fromRecords(fault);
        }
      });
      before = now.catch(() => undefined);
      return now;
    };
    const mark = randomUUID();
    /** What the work has left behind, once something was found. Then the connection is never used again. */
    let left: string | undefined;
    /** Looks for it. `within`: the work is not over. */
    const look = async (within: boolean) => {
      looked = true;
      const first = bound.get(client);
      if (!first) throw new Error('Nobody has looked at this connection before it was used.');
      const { rows: [is] } = await tell<{ left: string | null }>(first.look, [within, mark, company, first.settings], undefined, 'look');
      left ??= is ? is.left ?? undefined : 'nothing that PostgreSQL would name';
      if (left !== 'settings') return;
      // Settings that somebody changed for the whole server are no fault of the work. They are looked through one by one only now, because that takes longer.
      const changed = await tell<{ name: string }>("select name from pg_settings where source = 'session'");
      left = changed.rows.length ? `the setting ${changed.rows.map(({ name }) => name).join(', ')}` : undefined;
      if (!left) await begins();
    };
    /** Remembers how the connection is now. */
    const begins = async () => {
      const { rows: [now] } = await tell<{ names: string[]; settings: string }>(`select names, ${settingsOf('names')} as settings from (select array_agg(name order by name) as names from pg_settings where context = 'user' and name ~ '^[A-Za-z_.0-9]+$') all_names`);
      if (now) bound.set(client, { settings: now.settings, look: bound.get(client)?.look ?? lookFor(now.names) });
    };
    /** Ends the transaction, and looks in the same breath for what outlives one. Settings that PostgreSQL cannot list are set back, so that they reach nobody. */
    const over = async (how: 'commit' | 'rollback'): Promise<string> => {
      const [end, after] = await tell(`${how}; select case
        when coalesce(current_setting('madav.company', true), '') <> '' then 'a company'
        when exists (select from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()) then 'a lock'
        when exists (select from pg_listening_channels()) then 'an ear for messages' end as left; reset all`) as unknown as [QueryResult, QueryResult<{ left: string | null }>];
      left ??= after.rows[0]?.left ?? undefined;
      return end.command;
    };
    const nothingLeft = () => { if (left) throw new Error(`The work for a company left something behind: ${left}. Its connection is closed.`); };
    try {
      if (!bound.has(client)) {
        const why = await stepsAround(async <T extends object>(sql: string, values?: unknown[]) => (await tell<T>(sql, values)).rows);
        if (why.length) throw new Error(`Nothing is asked for a company with a role that could see them all: ${why.join('; ')}.`);
        await begins();
      }
      await tell('begin');
      // "true" is for this transaction alone: PostgreSQL forgets the company at its end, whether the work is kept or not.
      // The mark of this one transaction goes the same way.
      const named = await tell<{ closed: boolean }>("select set_config('madav.company', $1, true), set_config('madav.work', $2, true), row_security_active($3) as closed", [company, mark, COMPANY], undefined, 'name');
      if (named.rows[0]?.closed !== true) throw new Error('The companies are not closed off from each other in the records, so nothing is asked.');
      if (names) await tell(NAMES, namesOf(names));
      open = began = true;
      const found = await work(async <T extends object>(sql: string, values?: unknown[]) => {
        // Asked later, it could reach a connection that serves another company by then.
        if (!open) throw new Error('This company was left already. Whatever asks for it has to be waited for.');
        const why = refusedInside(sql);
        if (why) throw new Error(`This is not asked for a company: ${why}.`);
        return (await tell<T>(sql, values, () => !failed)).rows;
      });
      open = false;
      await before;
      // Also where the work did not listen to it.
      if (refused) throw new Error('Nothing of it is kept, because a part of it failed.');
      // Before the end, so that nothing is kept of work that has left something.
      await look(true);
      nothingLeft();
      doubt = true;
      const ended = await over('commit');
      doubt = ended === 'COMMIT';
      if (!doubt) throw new Error('PostgreSQL has taken the work back.');
      nothingLeft();
      clean = true;
      return found;
    } catch (fault) {
      failed = true;
      open = false;
      if (doubt && typeof fault === 'object' && fault !== null) inDoubt.add(fault);
      await before;
      if (!silent) {
        clean = await (async () => {
          if (began && !looked && !refused) await look(true);
          await over('rollback');
          // After a question that was refused, PostgreSQL can be asked only now, when all is taken back.
          if (began && !looked) await look(false);
          return !left;
        })().catch(() => false);
      }
      throw fault;
    } finally {
      client.off('error', lost);
      // Only a connection whose transaction is surely over serves the next one. In doubt it is closed, and with it goes the company.
      client.release(!(clean && client.getTransactionStatus() === 'I'));
    }
  };
}

export function companyRecords(within: Within, company: string, trial = false): CompanyRecords {
  return {
    ...logRecords(within, company, undefined, trial),
    ...emailRecords(within, company),
    ...entryRecords(within, company),
    ...settingsRecords(within, company),
    ...partRecords(within, company),
    async readCompany(id) {
      if (!isKey(id)) return undefined;
      return within(company, async (ask) => (await ask<KeptCompany>('select c.id, coalesce(l.name, c.name) as name from company c left join legal_company l on l.company = c.id and l.main where c.id = $1', [id]))[0]);
    },
  };
}

/** Each way around what closes the companies off, and what is said of a role that has it. */
const AROUND = {
  super: 'it is a superuser',
  around: 'it may step around row level security (bypassrls)',
  makes: 'it may make roles, or copy the whole of the records',
  given: 'it belongs to a role that PostgreSQL made for looking after the records',
  owns: 'it owns tables, or belongs to a role that does',
  adds: 'it may make tables',
  more: 'it may empty tables, or do more with them than read and write lines',
  named: 'a company is named for it already, before anybody asks',
  other: `it does not belong to ${APP_ROLE}, the role the tables are opened for`,
} as const;

/** Why the role that asks could step around what closes the companies off. An empty list: it cannot. */
export async function stepsAround(ask: Ask): Promise<string[]> {
  // Its own roles are itself and every one it belongs to, directly or not: it could become each of them.
  const [found] = await ask<Record<keyof typeof AROUND, boolean>>(
    `with own as (select * from pg_roles where pg_has_role(session_user, oid, 'member') or pg_has_role(current_user, oid, 'member')),
       place as (select oid from pg_namespace where nspname <> 'information_schema' and nspname not like 'pg\\_%')
     select
       (select bool_or(rolsuper) from own) as super,
       (select bool_or(rolbypassrls) from own) as around,
       (select bool_or(rolcreaterole or rolreplication) from own) as makes,
       exists (select from own where rolname like 'pg\\_%') as given,
       exists (select from pg_class c join place p on p.oid = c.relnamespace join own on own.oid = c.relowner)
         or exists (select from pg_proc f join place p on p.oid = f.pronamespace join own on own.oid = f.proowner) as owns,
       exists (select from place where has_schema_privilege(oid, 'create')) as adds,
       exists (select from pg_class c join place p on p.oid = c.relnamespace where c.relkind in ('r', 'p')
         and has_table_privilege(c.oid, 'truncate, references, trigger, maintain')) as more,
       coalesce(current_setting('madav.company', true), '') <> '' as named,
       not exists (select from own where rolname = $1) as other`,
    [APP_ROLE],
  );
  if (!found) throw new Error('PostgreSQL does not say what the role may do.');
  // A superuser may do all the rest too.
  if (found.super) return [AROUND.super];
  return (Object.keys(AROUND) as (keyof typeof AROUND)[]).filter((way) => found[way]).map((way) => AROUND[way]);
}

/** Whether the role may still make temporary tables. It never needs one, and what stands there outlives the work. The owner of the records can take that right away. */
export async function mayMakeTemporary(ask: Ask): Promise<boolean> {
  return (await ask<{ may: boolean }>("select has_database_privilege(current_database(), 'temporary') as may"))[0]?.may === true;
}
