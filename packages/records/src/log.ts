// The log of who did what, as the records keep it. How a step writes a line, and what guards it: docs/reference/log.md.
import { FIRST_KEEP, lineOf, logKinds, type Act, type KindOfAct, type LogFields, type LogNames, type LogPerson } from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import { putEmail, type EmailToSend } from './emails.ts';
import type { Ask } from './faults.ts';
import { keysStand, namesIn } from './part-names.ts';
import { timeIn } from './trial-version.ts';

/** A line as it stands there. */
export interface KeptLine { number: number; at: Date; kind: string; who?: string; forWhom?: string; fields: LogFields; /** What the keys in the fields point to. */ names?: LogNames }
/** How long the lines are kept, in months. `next`: a shorter time that waits for its day. */
export interface KeptKeep { months: number; next?: { months: number; from: Date } }
/** What held before in months, and from when the new one counts. */
export interface KeepChange { months: number; before: number; from: Date }
export interface LogQuestion { person?: string; kind?: string; from?: string; to?: string; before?: number; most: number }
/**
 * What the check has seen. The newest line and its mark can be kept somewhere else, and compared later.
 * `broken`: the first line that was changed, or before which one is missing. "keep": how long the log is kept is not what the log says of it.
 */
export interface CheckedLog { lines: number; newest: number; mark: string; broken?: number | 'keep' }

export interface LogRecords {
  /** Somebody of the company has signed in. */
  signedIn(who: LogPerson): Promise<void>;
  /** The newest first. */
  readLog(question: LogQuestion): Promise<KeptLine[]>;
  readLogKeep(): Promise<KeptKeep>;
  /**
   * Longer counts at once, shorter after 30 days: PostgreSQL holds that. The same as now takes back what waits.
   * `tell` hears what was changed, and may give back an email about it. Both are kept, or neither.
   */
  changeLogKeep(who: LogPerson, months: number, tell?: (change: KeepChange) => EmailToSend | undefined): Promise<KeptKeep>;
  /** Takes out what is older than the company keeps it, a part at a time, and gives back how many lines went. */
  removeOldLines(): Promise<number>;
  /** Works out every mark anew, and looks whether what stands beside the lines fits them. */
  checkLog(): Promise<CheckedLog>;
}

/**
 * The one way an act is written down: `work` does it, and its line is written at the very end, in the same transaction. Both are kept, or neither is.
 * The line can also be made from what the work has found. Undefined then says that nothing was done, and nothing is written. An act that is several things gives back several lines.
 */
export type Acting = <T>(line: Act | ((found: T) => Act | Act[] | undefined), work: (ask: Ask) => Promise<T>) => Promise<T>;

export const actingIn = (within: Within, company: string, kinds?: Record<string, KindOfAct>): Acting => (line, work) => within(company, async (ask) => {
  const found = await work(ask);
  const act = typeof line === 'function' ? line(found) : line;
  // Whoever writes a line holds the end of the chain until the act is kept. So it comes last, and others hardly wait.
  const seen = new Set<string>();
  for (const one of [act ?? []].flat()) {
    const line = lineOf(one, kinds);
    if (!await keysStand(ask, (kinds ?? logKinds as Record<string, KindOfAct>)[line.kind] ?? { by: 'app', fields: {} }, line.fields, seen)) throw new Error('This cannot be written into the log: a key in it is none of this company. docs/reference/log.md says what a line may carry.');
    await writeLine(ask, company, line);
  }
  return found;
});

/** Its number, its time and its mark are made by PostgreSQL. */
async function writeLine(ask: Ask, company: string, { kind, who, forWhom, fields }: ReturnType<typeof lineOf>): Promise<void> {
  await ask('insert into log (company, kind, who, who_name, for_whom, for_whom_name, fields) values ($1, $2, $3, $4, $5, $6, $7)', [company, kind, who?.id, who?.name, forWhom?.id, forWhom?.name, JSON.stringify(fields)]);
}

/** How many lines go in one transaction, and how many are checked in one. Each stays far under the time an answer may take. */
export const PARTS = { remove: 10_000, check: 20_000 };

/** Any number, as long as it stays the same: with the key of the company it is the lock for changing how long its log is kept. */
const KEEP_LOCK = 63;

export function logRecords(within: Within, company: string, parts = PARTS, trial = false): LogRecords {
  const act = actingIn(within, company);
  // What is shown follows the day of the app. What is done, such as taking lines out, goes by the clock: nobody brings a line back when the day goes back.
  const shown = timeIn(trial);
  return {
    signedIn: (who) => act({ kind: 'signed-in', who }, async () => undefined),
    readLog: (question) => within(company, (ask) => readLines(ask, question)),
    readLogKeep: () => within(company, (ask) => readKeep(ask, shown)),
    async changeLogKeep(who, months, tell) {
      const { after } = await act(({ after, line }: { after: KeptKeep; line?: { before: number; from: Date } }) => (
        // Chosen again as it stands, nothing was done.
        line && { kind: 'log-keep-changed', who, fields: { months, before: line.before, from: line.from.toISOString() } }
      ), async (ask) => {
        // Two at once: the second waits here, before it has read anything. A company's first change has no line yet that could be locked.
        await ask('select pg_advisory_xact_lock(hashtextextended($1, $2))', [company, KEEP_LOCK]);
        const was = await readKeep(ask);
        if ((was.next?.months ?? was.months) === months) return { after: await readKeep(ask, shown) };
        // What held until now, and from when the new one counts, is what PostgreSQL says.
        const [line] = await ask<{ before: number; from: Date }>('insert into log_keep (company, months) values ($1, $2) on conflict (company) do update set months = excluded.months returning months_before as before, counts_from as from', [company, months]);
        const email = line && tell?.({ months, ...line });
        if (email) await putEmail(ask, company, email);
        return { after: await readKeep(ask, shown), line };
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

/** What holds at this time, and what waits. By the clock, unless another time is named. */
async function readKeep(ask: Ask, at = 'clock_timestamp()'): Promise<KeptKeep> {
  const [kept] = await ask<{ months: number; from: Date; before: number; counts: boolean }>(`select months, counts_from as from, months_before as before, months >= months_before or counts_from <= ${at} as counts from log_keep`);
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
  const named = await namesIn(ask, found.map(({ number }) => number));
  return found.map(({ number, at, kind: what, who, forWhom, fields }) => ({ number: Number(number), at, kind: what, ...(who !== null && { who }), ...(forWhom !== null && { forWhom }), fields, ...(named.has(number) && { names: named.get(number) }) }));
}

interface Book { newest: number; mark: string; gone: number; gone_mark: string; said: number | null; strange: number | null }
/** Where the chain begins and ends, and what the newest line about a removal says of its beginning. */
const readBook = async (ask: Ask): Promise<Book> => (await ask<Book>(`select number::float8 as newest, encode(mark, 'hex') as mark, gone::float8 as gone, encode(gone_mark, 'hex') as gone_mark,
  (select (fields->>'last')::float8 from log where kind = 'log-removed' order by number desc limit 1) as said,
  -- The next line gets no earlier time than the book has. So one that is not that of the newest line, or lies ahead of the clock, was put there by hand. A minute is left for clocks that differ.
  coalesce((select number from log where at > clock_timestamp() + interval '1 minute' order by at, number limit 1),
    case when at <> (select at from log where number = log_book.number) then number end)::float8 as strange from log_book`))[0]
  ?? { newest: 0, mark: '', gone: 0, gone_mark: '', said: null, strange: null };

/**
 * Goes from the oldest line to the newest. Every mark is worked out from the one before it and from what stands in the line, as `log_adds` does in PostgreSQL.
 * So a line that was changed, one that is missing at any place, and one that was put in are found, also at the beginning and at the end.
 */
async function checkMarks(within: Within, company: string, part: number): Promise<CheckedLog> {
  for (let turn = 1; ; turn += 1) {
    const book = await within(company, readBook);
    let at = book.gone;
    let mark = book.gone_mark;
    let broken: CheckedLog['broken'] = book.gone !== (book.said ?? 0) ? book.gone + 1 : undefined;
    while (broken === undefined && at < book.newest) {
      const [seen] = await within(company, (ask) => ask<{ wrong: number | null; lines: number; mark: string | null }>(`
        with part as (select * from log where number > $1 and number <= $2),
          chain as (select number, mark, $1 + row_number() over (order by number) as right_number,
            sha256(coalesce(lag(mark) over (order by number), decode($3, 'hex')) || convert_to(jsonb_build_array(company, number, (extract(epoch from at) * 1000000)::bigint,
              kind, who, who_name, for_whom, for_whom_name, fields)::text, 'UTF8')) as right_mark,
            (who is null or (who, who_name) in (select id, name from log_person)) and (for_whom is null or (for_whom, for_whom_name) in (select id, name from log_person)) as named from part)
        select min(right_number) filter (where number <> right_number or mark <> right_mark or not named)::float8 as wrong, count(*)::int as lines,
          encode((select mark from chain order by number desc limit 1), 'hex') as mark from chain`, [at, Math.min(at + part, book.newest), mark]));
      const wanted = Math.min(part, book.newest - at);
      if (seen?.wrong != null) broken = seen.wrong;
      else if (seen?.lines !== wanted) broken = at + (seen?.lines ?? 0) + 1;
      at += wanted;
      mark = seen?.mark ?? '';
    }
    if (broken === undefined && mark !== book.mark) broken = book.newest;
    if (broken === undefined && book.strange !== null) broken = book.strange;
    if (broken === undefined) {
      // Whatever stands behind the end that was read came meanwhile, or was put in past the guards. The book knows of the first alone.
      // A name goes with the last line that speaks of it. One without a line says that lines were taken away.
      const beyond = await within(company, (ask) => ask(`select where exists (select from log where number > coalesce((select number from log_book), 0))
        or exists (select from log_person p where not exists (select from log where who = p.id and who_name = p.name) and not exists (select from log where for_whom = p.id and for_whom_name = p.name))`));
      if (beyond.length) broken = book.newest + 1;
    }
    if (broken === undefined && !await within(company, keepFits)) broken = 'keep';
    // Old lines that went by the rule meanwhile are no fault: then it begins anew.
    if (broken !== undefined && turn < 5 && (await within(company, readBook)).gone !== book.gone) continue;
    return { lines: book.newest - book.gone, newest: book.newest, mark: book.mark, ...(broken !== undefined && { broken }) };
  }
}

/** Whether how long the log is kept is what the last line about it says. All of it is asked at once, so that a change meanwhile is seen whole or not at all. */
async function keepFits(ask: Ask): Promise<boolean> {
  const [is] = await ask<{ months: number | null; before: number; from: Date; line: LogFields | null; removed: number | null; jumps: boolean }>(`select k.months, k.months_before as before, k.counts_from as from,
      (select fields from log where kind = 'log-keep-changed' order by number desc limit 1) as line,
      (select (fields->>'months')::int from log where kind = 'log-removed' order by number desc limit 1) as removed,
      -- Each change says what held before it, and that has to be what the one before has brought. Within seconds of the day a shorter time begins to count, both are right.
      exists (select from (select at, (fields->>'before')::int as before, lag((fields->>'months')::int) over by_number as months, lag((fields->>'before')::int) over by_number as held, lag((fields->>'from')::timestamptz) over by_number as since
          from log where kind = 'log-keep-changed' window by_number as (order by number)) change
        where case when months is null then before <> $1 and not exists (select from log_book where gone > 0)
          when months >= held then before <> months
          else before <> case when since <= at then months else held end and since not between at - interval '10 seconds' and at end) as jumps
    from (select) one left join log_keep k on true`, [FIRST_KEEP]);
  if (!is || is.jumps) return false;
  if (is.line) return is.months === is.line.months && is.before === is.line.before && is.from.toISOString() === is.line.from;
  // That line went by the rule. Then its time had long come, and the last removal has gone by it.
  return is.removed === null ? is.months === null : (is.months ?? FIRST_KEEP) === is.removed;
}
