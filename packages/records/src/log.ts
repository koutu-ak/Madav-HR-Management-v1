// The log of who did what, as the records keep it. How a step writes a line, and what guards it: docs/reference/log.md.
import { FIRST_KEEP, lineOf, type Act, type KindOfAct, type LogFields, type LogPerson } from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import type { Ask } from './faults.ts';

/** A line as it stands there. */
export interface KeptLine { number: number; at: Date; kind: string; who?: string; forWhom?: string; fields: LogFields }
/** How long the lines are kept, in months. `next`: a shorter time that waits for its day. */
export interface KeptKeep { months: number; next?: { months: number; from: Date } }
export interface LogQuestion { person?: string; kind?: string; from?: string; to?: string; before?: number; most: number }
/** What the check of the marks has seen. The newest line and its mark can be kept somewhere else, and compared later. */
export interface CheckedLog { lines: number; newest: number; mark: string; broken?: number }

export interface LogRecords {
  /** Somebody of the company has signed in. */
  signedIn(who: LogPerson): Promise<void>;
  /** The newest first. */
  readLog(question: LogQuestion): Promise<KeptLine[]>;
  readLogKeep(): Promise<KeptKeep>;
  /** Longer counts at once, shorter after 30 days: PostgreSQL holds that. The same as now takes back what waits. */
  changeLogKeep(who: LogPerson, months: number): Promise<KeptKeep>;
  /** Takes out what is older than the company keeps it, a part at a time, and gives back how many lines went. */
  removeOldLines(): Promise<number>;
  /** Works out every mark anew. `broken` is the first line that was changed, or before which one is missing. */
  checkLog(): Promise<CheckedLog>;
}

/**
 * The one way an act is written down: `work` does it, and its line is written at the very end, in the same transaction. Both are kept, or neither is.
 * The line can also be made from what the work has found. Undefined then says that nothing was done, and nothing is written.
 */
export type Acting = <T>(line: Act | ((found: T) => Act | undefined), work: (ask: Ask) => Promise<T>) => Promise<T>;

export const actingIn = (within: Within, company: string, kinds?: Record<string, KindOfAct>): Acting => (line, work) => within(company, async (ask) => {
  const found = await work(ask);
  const act = typeof line === 'function' ? line(found) : line;
  // Whoever writes a line holds the end of the chain until the act is kept. So it comes last, and others hardly wait.
  if (act) await writeLine(ask, company, lineOf(act, kinds));
  return found;
});

/** Its number, its time and its mark are made by PostgreSQL. */
async function writeLine(ask: Ask, company: string, { kind, who, forWhom, fields }: ReturnType<typeof lineOf>): Promise<void> {
  await ask('insert into log (company, kind, who, who_name, for_whom, for_whom_name, fields) values ($1, $2, $3, $4, $5, $6, $7)', [company, kind, who?.id, who?.name, forWhom?.id, forWhom?.name, JSON.stringify(fields)]);
}

/** How many lines go in one transaction, and how many are checked in one. Each stays far under the time an answer may take. */
export const PARTS = { remove: 10_000, check: 20_000 };

export function logRecords(within: Within, company: string, parts = PARTS): LogRecords {
  const act = actingIn(within, company);
  return {
    signedIn: (who) => act({ kind: 'signed-in', who }, async () => undefined),
    readLog: (question) => within(company, (ask) => readLines(ask, question)),
    readLogKeep: () => within(company, readKeep),
    async changeLogKeep(who, months) {
      const { after } = await act(({ before, was, after }: { before: number; was?: string; after: KeptKeep }) => {
        const from = after.next?.from ?? new Date();
        // Chosen again as it stands, nothing was done.
        return JSON.stringify(after) === was ? undefined : { kind: 'log-keep-changed', who, fields: { months, before, from: from.toISOString() } };
      }, async (ask) => {
        // Two at once: the second waits here, and sees what the first has done.
        await ask('select from log_keep for update');
        const was = await readKeep(ask);
        if (was.next?.months === months || (!was.next && was.months === months)) return { before: was.months, was: JSON.stringify(was), after: was };
        await ask('insert into log_keep (company, months) values ($1, $2) on conflict (company) do update set months = excluded.months', [company, months]);
        return { before: was.months, after: await readKeep(ask) };
      });
      return after;
    },
    async removeOldLines() {
      let all = 0;
      for (;;) {
        const went = await within(company, async (ask) => {
          const { months } = await readKeep(ask);
          const [gone] = await ask<{ count: number }>(`with old as (select max(number) as last from (
              select number from log where at < now() - make_interval(months => $1) order by at, number limit $2) part),
            went as (delete from log where number <= (select last from old) returning 1)
            select count(*)::int as count from went`, [months, parts.remove]);
          return gone?.count ?? 0;
        });
        all += went;
        if (went < parts.remove) return all;
      }
    },
    checkLog: () => checkMarks(within, company, parts.check),
  };
}

async function readKeep(ask: Ask): Promise<KeptKeep> {
  const [kept] = await ask<{ months: number; from: Date; before: number; counts: boolean }>('select months, counts_from as from, months_before as before, counts_from <= now() as counts from log_keep');
  if (!kept) return { months: FIRST_KEEP };
  return kept.counts ? { months: kept.months } : { months: kept.before, next: { months: kept.months, from: kept.from } };
}

const COLUMNS = `number, at, kind, who_name as who, for_whom_name as "forWhom", fields`;
interface FoundLine { number: string; at: Date; kind: string; who: string | null; forWhom: string | null; fields: LogFields }

async function readLines(ask: Ask, { person, kind, from, to, before, most }: LogQuestion): Promise<KeptLine[]> {
  // The numbers grow with the time, so a day is a stretch of them. Every search then goes down one index from its newest line, and stops when it has enough.
  const first = from === undefined ? '1' : (await ask<{ number: string }>('select number from log where at >= $1 order by at, number limit 1', [from]))[0]?.number;
  const last = to === undefined ? undefined : (await ask<{ number: string }>('select number from log where at < $1 order by at desc, number desc limit 1', [to]))[0]?.number;
  if (first === undefined || (to !== undefined && last === undefined)) return [];
  const upTo = Math.min(Number(last ?? Number.MAX_SAFE_INTEGER), (before ?? Number.MAX_SAFE_INTEGER) - 1);
  const values: unknown[] = [first, upTo, most];
  const and = kind === undefined ? '' : `and kind = $${values.push(kind)}`;
  const fits = `number between $1 and $2 ${and} order by number desc limit $3`;
  let found: FoundLine[];
  if (person === undefined) found = await ask<FoundLine>(`select ${COLUMNS} from log where ${fits}`, values);
  else {
    // By the key, so that somebody whose name has changed is found with all their lines, under whichever name.
    found = await ask<FoundLine>(`with people as (select distinct id from log_person where position(lower($${values.push(person)}) in lower(name)) > 0),
        lines as (select found.number from people cross join lateral (
          (select number from log where who = people.id and ${fits}) union all (select number from log where for_whom = people.id and ${fits})) found)
      select ${COLUMNS} from log where number = any (array(select distinct number from lines order by number desc limit $3)) order by number desc`, values);
  }
  return found.map(({ number, at, kind: what, who, forWhom, fields }) => ({ number: Number(number), at, kind: what, ...(who !== null && { who }), ...(forWhom !== null && { forWhom }), fields }));
}

interface Book { newest: number; mark: string; gone: number; gone_mark: string; said: number | null }
/** Where the chain begins and ends, and what the newest line about a removal says of its beginning. */
const readBook = async (ask: Ask): Promise<Book> => (await ask<Book>(`select number::float8 as newest, encode(mark, 'hex') as mark, gone::float8 as gone, encode(gone_mark, 'hex') as gone_mark,
  (select (fields->>'last')::float8 from log where kind = 'log-removed' order by number desc limit 1) as said from log_book`))[0]
  ?? { newest: 0, mark: '', gone: 0, gone_mark: '', said: null };

/**
 * Goes from the oldest line to the newest. Every mark is worked out from the one before it and from what stands in the line, as `log_adds` does in PostgreSQL.
 * So a line that was changed, one that is missing at any place, and one that was put in are found, also at the beginning and at the end.
 */
async function checkMarks(within: Within, company: string, part: number): Promise<CheckedLog> {
  for (let turn = 1; ; turn += 1) {
    const book = await within(company, readBook);
    let at = book.gone;
    let mark = book.gone_mark;
    let broken = book.gone !== (book.said ?? 0) ? book.gone + 1 : undefined;
    while (broken === undefined && at < book.newest) {
      const [seen] = await within(company, (ask) => ask<{ wrong: number | null; lines: number; mark: string | null }>(`
        with part as (select * from log where number > $1 and number <= $2),
          chain as (select number, mark, $1 + row_number() over (order by number) as right_number,
            sha256(coalesce(lag(mark) over (order by number), decode($3, 'hex')) || convert_to(jsonb_build_array(company, number, (extract(epoch from at) * 1000000)::bigint,
              kind, who, who_name, for_whom, for_whom_name, fields)::text, 'UTF8')) as right_mark from part)
        select min(right_number) filter (where number <> right_number or mark <> right_mark)::float8 as wrong, count(*)::int as lines,
          encode((select mark from chain order by number desc limit 1), 'hex') as mark from chain`, [at, Math.min(at + part, book.newest), mark]));
      const wanted = Math.min(part, book.newest - at);
      if (seen?.wrong != null) broken = seen.wrong;
      else if (seen?.lines !== wanted) broken = at + (seen?.lines ?? 0) + 1;
      at += wanted;
      mark = seen?.mark ?? '';
    }
    if (broken === undefined && mark !== book.mark) broken = book.newest;
    if (broken === undefined) {
      // Whatever stands behind the end that was read came meanwhile, or was put in past the guards. The book knows of the first alone.
      const beyond = await within(company, (ask) => ask('select from log where number > coalesce((select number from log_book), 0)'));
      if (beyond.length) broken = book.newest + 1;
    }
    // Old lines that went by the rule meanwhile are no fault: then it begins anew.
    if (broken !== undefined && turn < 5 && (await within(company, readBook)).gone !== book.gone) continue;
    return { lines: book.newest - book.gone, newest: book.newest, mark: book.mark, ...(broken !== undefined && { broken }) };
  }
}
