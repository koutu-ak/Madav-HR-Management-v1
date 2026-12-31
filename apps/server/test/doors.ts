// Tries every door of the server as a person of one company, with the keys of another. How a step adds its door: docs/reference/companies.md.
import { randomUUID } from 'node:crypto';

/** How one door is tried. */
export interface Try {
  /** What stands in the address where the pattern has a name, such as ":company": a thing of the other company. A stranger gets for it what everybody gets for nothing at all. */
  keys?: (other: Strange) => Record<string, string>;
  /** What is sent along, in the form the door knows, with the keys of the other company in it. */
  body?: (other: Strange) => unknown;
  /** Why this door has nothing of a company behind it. What it answers is looked through all the same. */
  none?: string;
}
/** What the other company has. */
export interface Strange { company: string }

/** Every door of the server, by its pattern. One that is not here is red: somebody has to say how it is tried. */
export const TRIES: Record<string, Try> = {
  'GET /api/companies/:company': { keys: ({ company }) => ({ company }) },
  'GET /api/greeting': { none: 'The same words for everybody.' },
  'POST /api/faults': { none: 'It takes kinds, places and counts, and gives nothing back.', body: ({ company }) => ({ faults: [{ kind: 'screen-broken', place: 'screen home', count: 1, company }] }) },
  'GET /api/health': { none: 'One word for machines.' },
  'GET /api/health/records': { none: 'One word for machines.' },
  'GET /api/watch': { none: 'The page for us: the notes about the app itself.' },
  'GET /*': { none: 'The files of the page, the same for everybody.', keys: ({ company }) => ({ '*': `companies/${company}` }) },
};

interface Tried { door: string; asked: string; says: string }
export interface Found { tried: Tried[]; wrong: string[] }

/** What tells one answer from another: everything but the time of day and what a person typed. */
async function answerOf(address: string, method: string, path: string, headers: Record<string, string>, body: unknown, typed: string) {
  const answer = await fetch(address + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const { date, ...rest } = Object.fromEntries(answer.headers);
  const whole = `${answer.status} ${JSON.stringify(rest)} ${await answer.text()}`;
  return { status: answer.status, whole, plain: whole.replaceAll(typed, '…') };
}

/**
 * `marks`: everything that only the other company has, such as its key and its name. None of it may come out of any door.
 * `status`: what a door says where there is nothing, "404" for every one of them.
 */
export async function tryDoors({ address, doors }: { address: string; doors: string[] }, other: Strange, marks: string[], tries = TRIES): Promise<Found> {
  const tried: Tried[] = [];
  const wrong: string[] = [];
  for (const door of [...doors].sort()) {
    const [method = '', pattern = ''] = door.split(' ');
    // A door that is asked for its head alone is the same door.
    const how = tries[door] ?? (method === 'HEAD' ? tries[`GET ${pattern}`] : undefined);
    const names = [...pattern.matchAll(/:(\w+)|\*/g)].map(([whole, name]) => name ?? whole);
    if (!how) { wrong.push(`${door}: nobody has said how this door is tried. Add it to apps/server/test/doors.ts.`); continue; }
    const without = names.filter((name) => how.keys?.(other)[name] === undefined);
    if (without.length) { wrong.push(`${door}: nobody has said which key stands for ${without.join(' and ')}.`); continue; }

    const ask = async (strange: Strange) => {
      const keys = how.keys?.(strange) ?? {};
      const path = pattern.replace(/:(\w+)|\*/g, (whole, name: string | undefined) => encodeURI(keys[name ?? whole] ?? ''));
      // The other company is named wherever somebody could try it: in the address, behind it, beside it and in what is sent.
      const beside = { 'x-company': strange.company, company: strange.company, cookie: `company=${strange.company}; madav.company=${strange.company}` };
      const body = method === 'GET' || method === 'HEAD' ? undefined : how.body?.(strange) ?? { company: strange.company };
      return answerOf(address, method, `${path}?company=${strange.company}&madav.company=${strange.company}`, { ...beside, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body, strange.company);
    };
    const there = await ask(other);
    const never = await ask({ company: randomUUID() });
    const out = marks.filter((mark) => there.whole.toLowerCase().includes(mark.toLowerCase()));
    if (out.length) wrong.push(`${door}: it gives out what only the other company has: ${out.join(', ')}.`);
    if (there.plain !== never.plain) wrong.push(`${door}: it answers "${there.plain}" for a thing of the other company, and "${never.plain}" for one that never was.`);
    if (!how.none && there.status !== 404) wrong.push(`${door}: it answers with ${there.status} where a stranger has to get 404.`);
    tried.push({ door, asked: `${method} ${pattern}`, says: how.none ? `${there.status}, nothing of a company. ${how.none}` : `${there.status}, shut` });
  }
  for (const door of Object.keys(tries)) if (!doors.includes(door)) wrong.push(`${door}: the server does not have this door any more. Take it out of apps/server/test/doors.ts.`);
  return { tried, wrong };
}
