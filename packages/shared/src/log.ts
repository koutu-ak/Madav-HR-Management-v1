// The log of who did what: the kinds of act, what a line may say of each, and what the server and the page send each other.
// How a step writes a line: docs/reference/log.md.

import { companyParts, type CompanyPart } from './parts.ts';
import { companySettings } from './set-up.ts';

// ── What a line may say ──

const KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The longest a name is kept as it was. */
const LONGEST_NAME = 200;
/** How long a company can keep its log, in months. */
export const keepMonths = [6, 12, 24, 36, 60] as const;
/** What holds until a company chooses. The change that made the log says the same. */
export const FIRST_KEEP = 24;
/** So many days after it was made shorter, the shorter time counts. */
export const KEEP_WAITS = 30;

// The forms a field can have. There is none for a free text, nor for a number somebody typed: a value itself never stands in the log.
export interface Form {
  (value: unknown): boolean;
  /** One that is right, for trying. */
  example: string | number;
  /** It is the key of a place, a team or a legal company: of which of them, or "part" where the field of that name says it. */
  points?: CompanyPart | 'part';
}
const form = (example: string | number, right: (value: unknown) => boolean): Form => Object.assign(right, { example });
/** One of a few words or numbers that stand in our program, such as the name of a field that was changed. */
export const oneOf = (list: readonly [string | number, ...(string | number)[]]): Form => form(list[0], (value) => list.some((one) => one === value));
/** A moment, as `toISOString` writes it. */
export const aTime = form('2026-12-31T10:00:00.000Z', (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value)));
/** In the place of a key: there was none. */
export const NO_KEY = 'none';
/**
 * The key of a place, a team or a legal company, which the app has made. It is no value of anybody, and says nothing by itself. The records take it only where such a one stands in the same company.
 * `orNone`: there can be none, and the line says so.
 */
export const aKeyOf = (points: CompanyPart | 'part', orNone = false): Form => Object.assign(form(orNone ? NO_KEY : '40000000-0000-4000-8000-000000000001', (value) => (typeof value === 'string' && KEY.test(value)) || (orNone && value === NO_KEY)), { points });
/** How many lines there were. Only for what the log says of itself. */
const aCount = form(3, (value) => Number.isSafeInteger(value) && Number(value) > 0);

export interface KindOfAct {
  /** Who does it: a person, or the app by itself. */
  by: 'person' | 'app';
  /** It is done to somebody, whose key and name the line has to carry. */
  forWhom?: true;
  /** What else a line may say, each field in its form. All of them have to be there, and nothing else. */
  fields: Record<string, Form>;
}

/** The kinds of act. A step adds its own here, and its words to `wording.log.kind`. A kind that was used once stays for good: older lines have it. */
export const logKinds = {
  'signed-in': { by: 'person', fields: {} },
  'signed-out': { by: 'person', fields: {} },
  /** All sign-ins of that person ended at once, on every device. */
  'signed-out-everywhere': { by: 'person', fields: {} },
  /** After five wrong codes the app lets nobody sign in with that address for a while. Who typed them is not known. */
  'sign-in-waits': { by: 'app', forWhom: true, fields: {} },
  /** `months` is what was chosen, `before` what held until then, and `from` when the new one counts. */
  'log-keep-changed': { by: 'person', fields: { months: oneOf(keepMonths), before: oneOf(keepMonths), from: aTime } },
  /** Written by PostgreSQL itself, together with the removal: the lines from when to when, how many, the number of the last one, and the rule in months. */
  'log-removed': { by: 'app', fields: { from: aTime, to: aTime, count: aCount, last: aCount, months: aCount } },
  /** Somebody has made the company, with an invitation from us. */
  'company-set-up': { by: 'person', fields: {} },
  /** Which of its settings, and never the value. */
  'company-changed': { by: 'person', fields: { setting: oneOf(companySettings) } },
  /** They said what they are called. The lines before keep the name from then. */
  'name-changed': { by: 'person', fields: {} },
  /** From now on somebody else is the first person. */
  'first-person-changed': { by: 'person', forWhom: true, fields: {} },
  /** Somebody can sign in to the company from now on, or cannot any more. */
  'let-in': { by: 'person', forWhom: true, fields: {} },
  'entry-ended': { by: 'person', forWhom: true, fields: {} },
  /** A place, a team or a legal company: which of these it is, and its key. Never its name: that is a value. */
  'part-added': { by: 'person', fields: { part: oneOf(companyParts), key: aKeyOf('part') } },
  'part-renamed': { by: 'person', fields: { part: oneOf(companyParts), key: aKeyOf('part') } },
  'part-closed': { by: 'person', fields: { part: oneOf(companyParts), key: aKeyOf('part') } },
  'part-opened': { by: 'person', fields: { part: oneOf(companyParts), key: aKeyOf('part') } },
  /** It stands under another team now, or under none. `was` and `is` are the keys of the one before and the new one. */
  'team-moved': { by: 'person', fields: { key: aKeyOf('team'), was: aKeyOf('team', true), is: aKeyOf('team', true) } },
  /** Somebody has another legal company, place or team: the one before, and the new one. */
  'belonging-changed': { by: 'person', forWhom: true, fields: { part: oneOf(companyParts), was: aKeyOf('part', true), is: aKeyOf('part', true) } },
} as const satisfies Record<string, KindOfAct>;

export type LogKind = keyof typeof logKinds;
export const isLogKind = (value: unknown): value is LogKind => typeof value === 'string' && Object.hasOwn(logKinds, value);

/** A person as the log keeps them: their key, and their name as it is now. */
export interface LogPerson { id: string; name: string }
export type LogFields = Record<string, string | number>;
/** An act as it is handed in. */
export interface Act { kind: string; who?: LogPerson; forWhom?: LogPerson; fields?: LogFields }

/** No name holds five digits. A number that got into one, such as that of a bank account, is made unreadable, and the act still has its line. */
function nameOf(name: string): string {
  const plain = [...name.trim()].slice(0, LONGEST_NAME).join('');
  return (plain.match(/\p{Nd}/gu)?.length ?? 0) < 5 ? plain : plain.replace(/\p{Nd}/gu, '•');
}

/** The line as it may be written. It throws where anything is missing or not known, and never repeats what it was given. */
export function lineOf(act: Act, kinds: Record<string, KindOfAct> = logKinds): Required<Pick<Act, 'kind' | 'fields'>> & Act {
  const refuse = (why: string): never => { throw new Error(`This cannot be written into the log: ${why}. docs/reference/log.md says what a line may carry.`); };
  if (Object.keys(act).some((one) => !['kind', 'who', 'forWhom', 'fields'].includes(one))) refuse('it carries something more');
  const kind = Object.hasOwn(kinds, act.kind) ? kinds[act.kind] : undefined;
  if (!kind) return refuse('its kind is not in the list');
  const person = (one: LogPerson | undefined, wanted: boolean, which: string): LogPerson | undefined => {
    if (!one !== !wanted) refuse(`it ${wanted ? 'does not say' : 'says'} ${which}`);
    if (!one) return undefined;
    if (typeof one.id !== 'string' || !KEY.test(one.id)) refuse(`the key of ${which} is none`);
    if (typeof one.name !== 'string' || !one.name.trim()) refuse(`the name of ${which} is missing`);
    return { id: one.id, name: nameOf(one.name) };
  };
  const fields = act.fields ?? {};
  if (Object.keys(fields).some((name) => !Object.hasOwn(kind.fields, name))) refuse('it has a field its kind does not know');
  for (const [name, right] of Object.entries(kind.fields)) if (!Object.hasOwn(fields, name) || !right(fields[name])) refuse(`its field "${name}" is missing, or not in its form`);
  return { kind: act.kind, who: person(act.who, kind.by === 'person', 'who did it'), forWhom: person(act.forWhom, kind.forWhom === true, 'for whom'), fields: { ...fields } };
}

// ── What the page asks, and what comes back ──

/** Where the page gets the lines. */
export const LOG_PATH = '/api/log';
/** Where it changes how long they are kept. */
export const LOG_KEEP_PATH = '/api/log/keep';
/** Where a person opens it. It is no place of the menu until the rights are there. */
export const LOG_ADDRESS = '/log';
/** So many lines come at once. */
export const LOG_LINES = 50;

/** What is searched for. Everything can be left out. */
export interface LogSearch {
  /** A part of a name: of who did it, or for whom. */
  person?: string;
  kind?: LogKind;
  /** From this moment on, and before that one: the beginning of a day and of the next one, where the person is. */
  from?: string;
  to?: string;
  /** Only the lines before this number, for more as one goes down. */
  before?: number;
}

/** The search in an address: the other way round of `searchOf`. */
export const inAddress = (search: LogSearch): string => {
  const all = Object.entries(search).filter(([, value]) => value !== undefined).map(([name, value]) => [name, String(value)]);
  return all.length ? `?${new URLSearchParams(all)}` : '';
};

/** Reads what stands in an address. Undefined: something in it is wrong. What it does not know it leaves alone. */
export function searchOf(query: unknown): LogSearch | undefined {
  const { person, kind, from, to, before } = (query ?? {}) as Record<string, unknown>;
  if (person !== undefined && (typeof person !== 'string' || person.length > LONGEST_NAME || person.includes('\0'))) return undefined;
  if (kind !== undefined && !isLogKind(kind)) return undefined;
  if ((from !== undefined && !aTime(from)) || (to !== undefined && !aTime(to))) return undefined;
  if (before !== undefined && (typeof before !== 'string' || !/^\d{1,15}$/.test(before))) return undefined;
  return { ...(typeof person === 'string' && person.trim() && { person: person.trim() }), ...(kind !== undefined && { kind }), ...(from !== undefined && { from: from as string }), ...(to !== undefined && { to: to as string }), ...(before !== undefined && { before: Number(before) }) };
}

/** A line as it travels. A kind that only a newer version of the app knows comes as "unknown": no line is ever left out. */
export interface LogLine {
  number: number; at: string; kind: LogKind | 'unknown'; who?: string; forWhom?: string;
  /** Without the keys: in their place stands what they point to, in `names`. */
  fields: LogFields;
  names?: LogNames;
}
/** What the keys of a line point to, by the field. The name it has today; what it was called when the line was written, where that is another one; and for a new name the one before. A key that says there was none is not here. Nothing in it: the key is that of nothing here. */
export type LogNames = Record<string, { name?: string; then?: string; before?: string }>;
/** How long the lines are kept, in months. `next` is there while a shorter time waits. */
export interface LogKeep { months: number; next?: { months: number; from: string } }

export type LogAnswer = {
  state: 'log';
  /** The newest first. */
  lines: LogLine[];
  /** There are older ones. */
  more: boolean;
  keep: LogKeep;
  /** What the last check has found: the number of the first line that was changed by hand or is missing, or that how long the log is kept is not what its lines say. */
  broken?: number | 'keep';
} | { state: 'away' };

export function isLogAnswer(value: unknown): value is LogAnswer {
  const all = value as Partial<Extract<LogAnswer, { state: 'log' }>> | { state: 'away' } | null | undefined;
  if (all?.state === 'away') return true;
  return all?.state === 'log' && Array.isArray(all.lines) && typeof all.more === 'boolean' && typeof all.keep?.months === 'number';
}

/**
 * Changed, or nothing of it was done: then the person tries again. "unknown": the records went away in the very moment of keeping it.
 * "away": nobody could say who asks, so the door was never reached, and nothing was done either.
 */
export type LogKeepAnswer = { state: 'changed'; keep: LogKeep } | { state: 'not-done' | 'unknown' | 'away' };
export const isLogKeepAnswer = (value: unknown): value is LogKeepAnswer => {
  const all = value as { state?: unknown; keep?: Partial<LogKeep> } | null | undefined;
  return all?.state === 'not-done' || all?.state === 'unknown' || all?.state === 'away' || (all?.state === 'changed' && typeof all.keep?.months === 'number');
};

/** How long somebody wants the log to be kept, or undefined where it is none of the choices. */
export function keepOf(value: unknown): number | undefined {
  const all = value as { months?: unknown } | null | undefined;
  return typeof all === 'object' && all !== null && Object.keys(all).length === 1 && oneOf(keepMonths)(all.months) ? Number(all.months) : undefined;
}
