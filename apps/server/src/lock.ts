// The lock in front of the trial version: a name and a password. It stands before everything else the server does, so a door that is added later
// is behind it by itself. It stays as long as the page of trial emails shows the codes of everybody, and what goes with it then: docs/reference/online.md.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { HEALTH_PATH, VERSION_PATH, wording } from '@madav-hr-management-v1/shared';
import type { Log } from './log.ts';

export interface LockPerson { name: string; password: string }

/** Reads "name: password, name: password". Undefined: it is not in that form. */
export function readLockPeople(text: string): LockPerson[] | undefined {
  const people: LockPerson[] = [];
  for (const one of text.split(/[,\n]/).map((part) => part.trim()).filter(Boolean)) {
    const [, name = '', password = ''] = /^([^:]+?)\s*:\s*(.+)$/.exec(one) ?? [];
    if (!name || [...password].length < 12 || people.some((other) => plain(other.name) === plain(name))) return undefined;
    people.push({ name, password });
  }
  return people;
}

export interface Tries {
  /** So many wrong tries are looked at right away. */
  free: number;
  /** Then one more each time so many milliseconds have gone by, whoever asks. */
  every: number;
}
const TRIES: Tries = { free: 10, every: 6000 };

/** The two doors a machine asks. They say that the app runs, and which commit, and nothing else. */
const OPEN = new RegExp(`^(?:${HEALTH_PATH}|${VERSION_PATH})(?:\\?|$)`);
const COOKIE = 'madav-trial-in';

/** A phone begins a name with a capital letter. */
const plain = (name: string) => name.trim().normalize('NFC').toLowerCase();
const markOf = (text: string) => createHash('sha256').update(text.normalize('NFC')).digest();
const same = (one: Buffer, two: Buffer) => one.length === two.length && timingSafeEqual(one, two);

/**
 * Says whether what is asked may go through. Otherwise it has answered already.
 * Wrong tries are counted for all together: an address can be made up, and many can try at once. So that nobody can lock the right people out by trying,
 * a browser that was let in before carries a mark, and with it the right password is always looked at.
 */
export function openLock(people: LockPerson[], log: Log, { free, every }: Tries = TRIES, now = Date.now): (request: IncomingMessage, response: ServerResponse) => boolean {
  const known = new Map(people.map(({ name, password }) => [plain(name), markOf(password)]));
  const nobody = markOf('');
  let left = free;
  let since = now();
  let said = false;
  /** Whether one more try may be looked at now. */
  const mayTry = () => {
    const more = Math.floor((now() - since) / every);
    if (more > 0) { left = Math.min(free, left + more); since += more * every; }
    if (left === free) said = false;
    return left > 0;
  };
  /** The mark of a browser that was let in as this person. It goes with the password: another one, and it is worth nothing. */
  const marked = (name: string) => createHmac('sha256', known.get(name) ?? nobody).update(`${COOKIE} ${name}`).digest('base64url');

  return (request, response) => {
    if ((request.method === 'GET' || request.method === 'HEAD') && OPEN.test(request.url ?? '')) return true;
    const refuse = (status: 401 | 429, words: string, headers: Record<string, string>) => {
      // What was sent along is not read. Then the connection is not used for anything else.
      const body = request.method !== 'GET' && request.method !== 'HEAD';
      response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...(body && { connection: 'close' }), ...headers });
      response.end(request.method === 'HEAD' ? undefined : words);
      return false;
    };
    const ask = () => refuse(401, wording.trial.lock.ask, { 'www-authenticate': `Basic realm="${wording.appName}", charset="UTF-8"` });
    const [, sent] = /^basic +([\w+/=-]+)$/i.exec(request.headers.authorization ?? '') ?? [];
    if (!sent) return ask();
    const [, typed = '', password = ''] = /^([^:]*):(.*)$/s.exec(Buffer.from(sent, 'base64').toString('utf8')) ?? [];
    const name = plain(typed);
    const mark = marked(name);
    const carried = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.cookie ?? '')?.[1] ?? '';
    const before = known.has(name) && same(Buffer.from(carried), Buffer.from(mark));
    if (!before && !mayTry()) return refuse(429, wording.trial.lock.wait, { 'retry-after': String(Math.ceil(every / 1000)) });
    const right = same(markOf(password), known.get(name) ?? nobody) && known.has(name);
    if (!right) {
      mayTry();
      left = Math.max(0, left - 1);
      if (!left && !said) {
        said = true;
        log.warn('Many wrong names or passwords were tried at the lock. Further tries are slowed down');
      }
      return ask();
    }
    if (!before) response.setHeader('set-cookie', `${COOKIE}=${mark}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`);
    return true;
  };
}
