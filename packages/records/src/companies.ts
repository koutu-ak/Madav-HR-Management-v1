// What keeps the companies apart when the records are asked: docs/reference/companies.md.
// PostgreSQL itself refuses, by a rule on each table. Here the company is named, for one transaction and no longer.
import { randomUUID } from 'node:crypto';
import { DatabaseError, type Pool, type PoolClient, type QueryResult } from 'pg';
import { fromRecords, type Ask } from './faults.ts';
import { hiddenSign, statementsOf } from './statements.ts';

/** The role the tables are opened for. The app asks with it, or with one that belongs to it. It is made by hand, once. */
export const APP_ROLE = 'madav_app';
/** The table of the companies. In every other table that belongs to one, the column of this name says to which. */
export const COMPANY = 'company';
/** The company that is named now, as the rule of each table asks for it. None is named: it is empty, and no line fits. */
export const NAMED_COMPANY = "nullif(current_setting('madav.company', true), '')::uuid";

export interface KeptCompany { id: string; name: string }

/** Everything of one company. Each of these is one transaction, in which that company alone is there. */
export interface CompanyRecords {
  /** The company with this key. Undefined: there is none, or it is another one, and nobody can tell which. */
  readCompany(id: string): Promise<KeptCompany | undefined>;
}

/** The form of a key. Anything else is the key of nothing. */
export const isKey = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** What ends a transaction, or changes something for the whole connection. */
const LEAVES = /^(begin|start|commit|end|rollback|abort|savepoint|release|prepare|execute|deallocate|set|reset|discard|do|call|listen|lock|copy|declare)$/;
/** What names a company, or keeps something that belongs to none, wherever it stands in a question. */
const NAMES = /set_config|madav\.|pg_settings|\blo_\w+|pg_largeobject/i;
/** The texts that were looked at already. They stand in this part and are few, because a value never stands in one. */
const known = new Set<string>();

/** Why this question may not be asked inside the work for a company. That it stays there is `askWithin`'s alone to see to. */
export function leaves(sql: string): string | undefined {
  if (known.has(sql)) return undefined;
  const [first, ...more] = statementsOf(sql);
  if (!first || more.length || hiddenSign(sql)) return 'it is not one single question';
  if (first[0]?.kind !== 'word' || LEAVES.test(first[0].is)) return `it begins with "${first[0]?.is}", which could end the transaction or stay on the connection`;
  const named = NAMES.exec(sql)?.[0];
  if (named) return `"${named}" stands in it, and the company is named in one place alone`;
  if (known.size > 2000) known.clear();
  known.add(sql);
  return undefined;
}

/** Asks for one company. Everything `work` asks is kept whole or not at all. */
export type Within = <T>(company: string, work: (ask: Ask) => Promise<T>) => Promise<T>;

export function askWithin(pool: Pool): Within {
  // Each connection is looked at once, before it is first asked for a company.
  const bound = new WeakSet<PoolClient>();
  return async (company, work) => {
    if (!isKey(company)) throw new Error('No company was named, so nothing is asked.');
    const client = await pool.connect().catch((fault: unknown) => { throw fromRecords(fault); });
    // Lost while it is in use, the question under way fails by itself. Without a listener the whole process would end.
    const lost = () => undefined;
    client.on('error', lost);
    // PostgreSQL did not answer, so nobody knows what the connection still does.
    let silent = false;
    let open = false;
    let failed = false;
    let clean = false;
    // One question after the other, also where the work asks several at once.
    let before: Promise<unknown> = Promise.resolve();
    const tell = <T extends object>(sql: string, values?: unknown[], wanted = () => true) => {
      const now = before.then(async () => {
        if (silent || !wanted()) throw new Error('It was not asked any more, because something before it failed.');
        try { return await client.query<T>(sql, values); } catch (fault) {
          silent ||= !(fault instanceof DatabaseError);
          throw fromRecords(fault);
        }
      });
      before = now.catch(() => undefined);
      return now;
    };
    const mark = randomUUID();
    let stray = false;
    /** Whether the work is somewhere else than it began: in another transaction, in none, or with another company. After a question that failed PostgreSQL answers only once all is taken back. */
    const strayed = async () => {
      await before;
      if (client.getTransactionStatus() === 'E') return false;
      const still = await tell<{ own: boolean }>("select current_setting('madav.work', true) is not distinct from $1 and current_setting('madav.company', true) is not distinct from $2 as own", [mark, company]);
      stray = still.rows[0]?.own !== true;
      return stray;
    };
    /** Ends the transaction, and asks in the same breath whether a company is still named on the connection. */
    const over = async (how: 'commit' | 'rollback'): Promise<[ended: string, gone: boolean]> => {
      const [end, left] = await tell(`${how}; select coalesce(current_setting('madav.company', true), '') = '' as gone`) as unknown as [QueryResult, QueryResult<{ gone: boolean }>];
      return [end.command, left.rows[0]?.gone === true];
    };
    try {
      if (!bound.has(client)) {
        const why = await stepsAround(async <T extends object>(sql: string, values?: unknown[]) => (await tell<T>(sql, values)).rows);
        if (why.length) throw new Error(`Nothing is asked for a company with a role that could see them all: ${why.join('; ')}.`);
        bound.add(client);
      }
      await tell('begin');
      // "true" is for this transaction alone: PostgreSQL forgets the company at its end, whether the work is kept or not.
      // The mark of this one transaction goes the same way.
      const named = await tell<{ closed: boolean }>("select set_config('madav.company', $1, true), set_config('madav.work', $2, true), row_security_active($3) as closed", [company, mark, COMPANY]);
      if (named.rows[0]?.closed !== true) throw new Error('The companies are not closed off from each other in the records, so nothing is asked.');
      open = true;
      const found = await work(async <T extends object>(sql: string, values?: unknown[]) => {
        // Asked later, it could reach a connection that serves another company by then.
        if (!open) throw new Error('This company was left already. Whatever asks for it has to be waited for.');
        const why = leaves(sql);
        if (why) throw new Error(`This is not asked for a company: ${why}.`);
        return (await tell<T>(sql, values, () => !failed)).rows;
      });
      open = false;
      if (await strayed()) throw new Error('The work for a company left its transaction, or named another company. Its connection is closed.');
      // Where a question has failed and nobody listened, PostgreSQL takes everything back, and says so in the place of "commit".
      const [ended, gone] = await over('commit');
      clean = gone;
      stray = !gone;
      if (!gone) throw new Error('The work for a company left it named on the connection, which is closed.');
      if (ended !== 'COMMIT') throw new Error('Nothing of it is kept, because a part of it failed.');
      return found;
    } catch (fault) {
      failed = true;
      const working = open;
      open = false;
      if (working && !silent) await strayed().catch(() => undefined);
      if (!silent) clean = await over('rollback').then(([, gone]) => gone && !stray, () => false);
      throw fault;
    } finally {
      client.off('error', lost);
      // Only a connection whose transaction is surely over serves the next one. In doubt it is closed, and with it goes the company.
      client.release(!(clean && client.getTransactionStatus() === 'I'));
    }
  };
}

export function companyRecords(within: Within, company: string): CompanyRecords {
  return {
    async readCompany(id) {
      if (!isKey(id)) return undefined;
      return within(company, async (ask) => (await ask<KeptCompany>('select id, name from company where id = $1', [id]))[0]);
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
       not exists (select from own where rolname = $1) as other`,
    [APP_ROLE],
  );
  if (!found) throw new Error('PostgreSQL does not say what the role may do.');
  // A superuser may do all the rest too.
  if (found.super) return [AROUND.super];
  return (Object.keys(AROUND) as (keyof typeof AROUND)[]).filter((way) => found[way]).map((way) => AROUND[way]);
}
