// The notes about faults and the alarms, as the records keep them. What may stand in a note: docs/reference/faults.md.
import { DatabaseError } from 'pg';
import { ChangeFault } from './changes.ts';

/** What the records can say about a fault of their own. Never its text: PostgreSQL puts into it what somebody typed. */
export type RecordsFaultKind = 'records-away' | 'records-busy' | 'records-full' | 'value-refused' | 'rule-refused' | 'question-refused' | 'change-refused';

export interface KeptFault { kind: string; place: string; number: string; count: number; first: Date; last: Date }
export interface KeptAlarm { kind: string; place: string; since: Date }

/** Asks PostgreSQL. Every question of this part goes through one of these. */
export type Ask = <T extends object>(sql: string, values?: unknown[]) => Promise<T[]>;

// What came out of a question. An error alone does not tell whether it is one of the records or of the program.
const heard = new WeakSet<object>();

/** Remembers that the records were asked when this fault came. */
export function fromRecords(fault: unknown): unknown {
  // These two are mistakes in the program, wherever they come from.
  if (typeof fault === 'object' && fault !== null && !(fault instanceof TypeError || fault instanceof RangeError)) heard.add(fault);
  return fault;
}

/** Which kind of fault of the records this is, or undefined where it is none. */
export function recordsFault(fault: unknown): RecordsFaultKind | undefined {
  if (fault instanceof ChangeFault) return fault.again ? recordsFault(fault.cause) ?? 'records-away' : 'change-refused';
  if (fault instanceof DatabaseError) return kindOf(fault.code ?? '');
  return typeof fault === 'object' && fault !== null && heard.has(fault) ? 'records-away' : undefined;
}

/** By the classes PostgreSQL sorts its faults into: https://www.postgresql.org/docs/18/errcodes-appendix.html */
function kindOf(code: string): RecordsFaultKind {
  if (code === '57014' || /^(40|55)/.test(code)) return 'records-busy';
  if (code.startsWith('53')) return 'records-full';
  if (/^(08|28|3D|57|58)/.test(code)) return 'records-away';
  if (/^2[12]/.test(code)) return 'value-refused';
  if (/^(23|44)/.test(code)) return 'rule-refused';
  return 'question-refused';
}

/** Adds these to what stands there: the count grows, the first time stays, the last one moves on. All of them or none. */
export async function addFaults(ask: Ask, faults: KeptFault[]): Promise<void> {
  // Always in one order, so that two copies of the app that write the same notes never wait for each other.
  const sorted = faults.toSorted((a, b) => (`${a.kind} ${a.place}` < `${b.kind} ${b.place}` ? -1 : 1));
  await ask(
    `insert into fault (kind, place, number, count, first_time, last_time)
     select * from unnest($1::text[], $2::text[], $3::text[], $4::bigint[], $5::timestamptz[], $6::timestamptz[])
     on conflict (kind, place) do update set number = excluded.number, count = fault.count + excluded.count,
       first_time = least(fault.first_time, excluded.first_time), last_time = greatest(fault.last_time, excluded.last_time)`,
    [sorted.map((one) => one.kind), sorted.map((one) => one.place), sorted.map((one) => one.number), sorted.map((one) => one.count), sorted.map((one) => one.first), sorted.map((one) => one.last)],
  );
}

/** The newest first. */
export async function readFaults(ask: Ask, most: number): Promise<KeptFault[]> {
  const found = await ask<Omit<KeptFault, 'count'> & { count: string }>('select kind, place, number, count, first_time as first, last_time as last from fault order by last_time desc, kind, place limit $1', [most]);
  return found.map((one) => ({ ...one, count: Number(one.count) }));
}

/** Says whether it is new. While the case goes on it is not, whichever copy of the app asks. */
export async function raiseAlarm(ask: Ask, { kind, place, since }: KeptAlarm): Promise<boolean> {
  const raised = await ask(
    `insert into alarm (kind, place, raised) values ($1, $2, $3)
     on conflict (kind, place) do update set raised = excluded.raised, ended = null where alarm.ended is not null
     returning kind`,
    [kind, place, since],
  );
  return raised.length > 0;
}

export async function endAlarm(ask: Ask, kind: string, place: string): Promise<void> {
  await ask('update alarm set ended = now() where kind = $1 and place = $2 and ended is null', [kind, place]);
}

/** The alarms that go on, the oldest first. */
export async function readAlarms(ask: Ask): Promise<KeptAlarm[]> {
  return ask<KeptAlarm>('select kind, place, raised as since from alarm where ended is null order by raised, kind, place');
}
