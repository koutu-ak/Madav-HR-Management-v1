// Signing in with a code by email: the limits, and what the page and the server send each other. How it holds: docs/reference/signing-in.md.
import { isEmailAddress } from './emails.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The limits. Every time is in milliseconds. */
export const SIGN_IN = {
  /** A code has so many digits, and holds so long. */
  digits: 6,
  holds: 10 * MINUTE,
  /** The same browser gets a new one for the same address after this at the earliest. */
  pause: MINUTE,
  /** After so many wrong codes the sign-in waits so long. */
  wrong: 5,
  waits: 15 * MINUTE,
  /** So long a wrong code counts, where no wait came of it. */
  counts: 24 * HOUR,
  /** So many codes go to one address in the time of one wait. */
  codes: 5,
  /** So many wrong codes for all addresses together, in this quarter of an hour and the one before: from then on a browser that is not known needs two codes. */
  many: 20,
  /** So long somebody stays signed in, and so long on a device of their own. */
  stays: 12 * HOUR,
  staysOwn: 30 * 24 * HOUR,
  /** So long a browser stays known for an account after the last sign-in. Browsers keep nothing for longer than 400 days. */
  known: 400 * 24 * HOUR,
} as const;

// ── What is sent ──

/** GET: who is signed in. POST: a code is tried. */
export const SIGN_IN_PATH = '/api/sign-in';
/** POST: asks for a code. */
export const SIGN_IN_CODE_PATH = '/api/sign-in/code';
/** PUT: somebody with several companies chooses one. */
export const SIGN_IN_COMPANY_PATH = '/api/sign-in/company';
/** POST: signs out, here or everywhere. */
export const SIGN_OUT_PATH = '/api/sign-out';
/**
 * The headings in which the page says, with every question, which company it shows and for whom it was made: the keys of the company, and of the person in it.
 * Whoever has not chosen a company yet is no person there. For them it is `who`, which tells one account from another.
 * In a second window somebody can go over to another company, or somebody else can sign in. What is pressed in the first one would otherwise be done there, or in the name of the other person.
 * Where one of them is not that of the sign-in, the answer has the status 409 and is an `ElsewhereAnswer`, and nothing is done.
 */
export const COMPANY_HEADER = 'madav-company';
export const PERSON_HEADER = 'madav-person';
export interface ElsewhereAnswer { state: 'other-company' | 'other-person' }
export const isElsewhereAnswer = (value: unknown): value is ElsewhereAnswer => ['other-company', 'other-person'].includes(String((value as { state?: unknown } | null | undefined)?.state));
/** Where a person sees who is signed in, and signs out everywhere. */
export const ACCOUNT_ADDRESS = '/account';

/** The one form of an address: two ways of typing it are one account. */
export const plainAddress = (typed: string): string => typed.trim().normalize('NFC').toLowerCase();

const fieldsOf = (value: unknown, names: string): Record<string, unknown> | undefined => (
  typeof value === 'object' && value !== null && Object.keys(value).sort().join() === names ? value as Record<string, unknown> : undefined);

/** The address somebody asks a code for, or undefined where it is none. */
export function askedAddressOf(value: unknown): string | undefined {
  const address = fieldsOf(value, 'address')?.address;
  if (typeof address !== 'string' || address.length > 1000) return undefined;
  const plain = plainAddress(address);
  return isEmailAddress(plain) ? plain : undefined;
}

/** What somebody typed or pasted as a code: its digits alone, or undefined where it is none. */
export function codeOf(typed: string): string | undefined {
  const digits = typed.normalize('NFKC').replace(/[\s\-\u2010-\u2015]/g, '');
  return new RegExp(`^[0-9]{${SIGN_IN.digits}}$`).test(digits) ? digits : undefined;
}

/** A code that is tried. `own`: this is a device of their own. */
export function triedCodeOf(value: unknown): { code: string; own: boolean } | undefined {
  const { code, own } = fieldsOf(value, 'code,own') ?? {};
  const digits = typeof code === 'string' && code.length <= 100 ? codeOf(code) : undefined;
  return digits !== undefined && typeof own === 'boolean' ? { code: digits, own } : undefined;
}

/** The key of the company somebody chooses. Whether it is one of theirs, the records say. */
export function chosenCompanyOf(value: unknown): string | undefined {
  const company = fieldsOf(value, 'company')?.company;
  return typeof company === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(company) ? company : undefined;
}

/** Whether somebody signs out everywhere, or here alone. */
export function signOutOf(value: unknown): boolean | undefined {
  const everywhere = fieldsOf(value, 'everywhere')?.everywhere;
  return typeof everywhere === 'boolean' ? everywhere : undefined;
}

// ── What comes back ──

interface ACompany { id: string; name: string }

/** Who is signed in with this browser. */
export type WhoAnswer = {
  state: 'nobody';
  /** This browser has asked for a code that still holds. */
  asked?: true;
  /** Emails are trial emails here, so the code stands on their page. */
  trialEmails?: true;
} | {
  state: 'signed-in';
  /** Tells one account from another on the page. It is made from its key, and does not give that away. */
  who: string;
  /** The person in the company they have chosen: their key there, and their name. */
  person?: string;
  name?: string;
  /** Not there: they have several, and have not chosen yet. */
  company?: ACompany;
  /** All companies they may enter. */
  companies: ACompany[];
  /** They are the first person of the company they have chosen. */
  first?: true;
  /** They have an invitation to set up a company that holds, and have not done it yet. */
  setsUp?: true;
} | { state: 'away' };

export function isWhoAnswer(value: unknown): value is WhoAnswer {
  const all = value as Partial<Extract<WhoAnswer, { state: 'signed-in' }>> | { state: 'nobody' | 'away' } | null | undefined;
  return all?.state === 'nobody' || all?.state === 'away' || (all?.state === 'signed-in' && Array.isArray(all.companies) && typeof all.who === 'string');
}

/**
 * What comes after asking for a code. It is the same whether anybody has an account with that address or not.
 * `again`: so many seconds until this browser can ask for a new one. `before`: that was too soon, and the one that was sent before still holds. `minutes`: so long nothing is sent for this address.
 */
export type AskedCodeAnswer = { state: 'sent'; again: number; before?: true } | { state: 'waits'; minutes: number } | { state: 'away' };
export function isAskedCodeAnswer(value: unknown): value is AskedCodeAnswer {
  const all = value as { state?: unknown; again?: unknown; minutes?: unknown } | null | undefined;
  return all?.state === 'away' || (all?.state === 'sent' && typeof all.again === 'number') || (all?.state === 'waits' && typeof all.minutes === 'number');
}

/**
 * What comes after trying a code. `over`: there is none that holds for this browser any more. `second`: it was right, and another one was sent, because many wrong ones are tried at the moment.
 * `away`: the records did not answer. The same code can be tried again, and at worst it is used up.
 */
export type TriedCodeAnswer = { state: 'signed-in' } | { state: 'wrong' | 'over' | 'second' | 'away' } | { state: 'waits'; minutes: number };
export function isTriedCodeAnswer(value: unknown): value is TriedCodeAnswer {
  const all = value as { state?: unknown; minutes?: unknown } | null | undefined;
  return ['signed-in', 'wrong', 'over', 'second', 'away'].includes(String(all?.state)) || (all?.state === 'waits' && typeof all.minutes === 'number');
}

/** What comes after choosing a company, and after signing out. */
export type DoneAnswer = { state: 'done' | 'away' };
export const isDoneAnswer = (value: unknown): value is DoneAnswer => ['done', 'away'].includes(String((value as { state?: unknown } | null | undefined)?.state));
