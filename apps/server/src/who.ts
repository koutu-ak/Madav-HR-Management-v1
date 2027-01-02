// Who asks: the keys a browser carries, and who is signed in with them. How it holds: docs/reference/signing-in.md.
import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import type { KeptSession, Records } from '@madav-hr-management-v1/records';
import { SIGN_IN, WATCH_PATH, type LogPerson } from '@madav-hr-management-v1/shared';
import type { FastifyRequest } from 'fastify';
import { isThisComputer } from './settings.ts';

export interface Who extends Omit<KeptSession, 'account'> {
  /** Tells one account from another, for the page. It does not give the key of the account away. */
  who: string;
  /** The mark of their sign-in. With it an act looks again, at its very end, whether that still holds. Only in tests there is none. */
  session?: Buffer;
  /** Whether they are the first person of the company they have chosen. */
  first(): Promise<boolean>;
  /** As whom they are signed in, in the company they have chosen. */
  person(): Promise<LogPerson | undefined>;
}

// ── Keys and codes ──

/** A key nobody can guess: 256 bits of real chance. */
export const newKey = (): string => randomBytes(32).toString('base64url');
/** What the records keep of a key. It does not lead back to it. */
export const markOf = (key: string): Buffer => createHash('sha256').update(key).digest();
/** Six digits of real chance, each as likely as any other. */
export const newCode = (): string => String(randomInt(10 ** SIGN_IN.digits)).padStart(SIGN_IN.digits, '0');
/** What the records keep of a code. Six digits are soon tried, so the key of the browser goes into the mark: who has the records alone cannot try even one. */
export const markOfCode = (browser: string, code: string): Buffer => createHmac('sha256', browser).update(`code ${code}`).digest();

// ── Cookies ──

type Cookie = 'session' | 'browser';
const KEY = /^[\w-]{43}$/;

export interface Cookies {
  read(request: FastifyRequest, which: Cookie): string | undefined;
  /** The heading that gives a browser this key for so many milliseconds. Without a key it takes the one away. */
  give(request: FastifyRequest, which: Cookie, key?: string, holds?: number): string;
  carries(request: FastifyRequest): boolean;
}

/**
 * No program of a page can read them, and only our own pages get them sent along. Over a safe connection alone: "__Host-" lets the browser itself hold that.
 * Only an app that answers on this very computer, as `npm start` does, goes without. Behind a front door with a safe connection, that one says so.
 */
export function cookiesAt(host: string): Cookies {
  const isSafe = ({ headers }: FastifyRequest) => !isThisComputer(host) || headers['x-forwarded-proto'] === 'https';
  const nameOf = (request: FastifyRequest, which: Cookie) => `${isSafe(request) ? '__Host-' : ''}madav-${which}`;
  const read = (request: FastifyRequest, which: Cookie) => {
    const name = nameOf(request, which);
    const found = request.headers.cookie?.split(';').map((one) => one.trim()).find((one) => one.startsWith(`${name}=`))?.slice(name.length + 1);
    return found !== undefined && KEY.test(found) ? found : undefined;
  };
  return {
    read,
    give: (request, which, key = '', holds = 0) => `${nameOf(request, which)}=${key}; Path=/; Max-Age=${Math.floor(holds / 1000)}; HttpOnly; SameSite=Lax${isSafe(request) ? '; Secure' : ''}`,
    carries: (request) => read(request, 'session') !== undefined || read(request, 'browser') !== undefined,
  };
}

// ── Who is signed in ──

/** So long a server remembers whom it saw, for the page that says how the app is while the records are away. */
const REMEMBERS = 3_600_000;
const MOST = 5000;

/**
 * Looks it up in the records at every question, so that a sign-in that was ended anywhere is over at once in every copy of the app.
 * It throws while they are away. Then the page for us alone still opens, for whoever this server saw a short while ago: it says what is wrong, and nothing of a company.
 */
export function askWho(records: Pick<Records, 'of' | 'signIn'>, cookies: Cookies, now = Date.now): (request: FastifyRequest, door?: string) => Promise<Who | undefined> {
  const seen = new Map<string, { who: Who; at: number }>();
  return async (request, door) => {
    const key = cookies.read(request, 'session');
    if (key === undefined) return undefined;
    const mark = markOf(key);
    const name = mark.toString('base64');
    let is: KeptSession | undefined;
    try { is = await records.signIn.read(mark); } catch (fault) {
      const lately = seen.get(name);
      if (door === `GET ${WATCH_PATH}` && lately && now() - lately.at < REMEMBERS) return lately.who;
      throw fault;
    }
    seen.delete(name);
    if (!is) return undefined;
    const { account, company, companies, setsUp } = is;
    let person: Promise<LogPerson | undefined> | undefined;
    const who: Who = { first: async () => false, who: createHash('sha256').update(`who ${account}`).digest('hex').slice(0, 16), companies, session: mark, ...(setsUp && { setsUp }), ...(company !== undefined && { company }), person: () => (person ??= company === undefined ? Promise.resolve(undefined) : records.of(company).readEntry(account).catch((fault: unknown) => { person = undefined; throw fault; })) };
    who.first = async () => company !== undefined && await records.of(company).readFirst() === (await who.person())?.id;
    seen.set(name, { who, at: now() });
    for (const oldest of seen.keys()) { if (seen.size <= MOST) break; seen.delete(oldest); }
    return who;
  };
}
