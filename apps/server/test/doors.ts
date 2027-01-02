// Tries every door of the server as a person of one company, with real things of another. How a step adds its door: docs/reference/companies.md.
import { randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { KeptCompany, TryingRecords } from '@madav-hr-management-v1/records';

/** A kind of thing that has a key, such as a company. */
export interface Thing {
  /**
   * Puts a real, new one into this company. Gives back its key, and its marks: what only this company has, and what no door may give to another.
   * It is called many times. `word` is another one each time: put into a name, it makes the name one of a kind.
   */
  make(records: TryingRecords, company: KeptCompany, word: string): Promise<{ key: string; marks: string[] }>;
}
/** A step adds its kind of thing here. */
export const THINGS: Record<string, Thing> = {
  company: { make: async (_records, { id, name }) => ({ key: id, marks: [name] }) },
  place: inserted('place', "name, country, zone", "'GB', 'Europe/London'"),
  team: inserted('team', 'name'),
  legalCompany: inserted('legal_company', 'name, main, country, currency, dates, numbers, zone', "false, 'GB', 'GBP', 'dd/MM/yyyy', '1,234,567.89', 'Europe/London'"),
  person: {
    make: async (records, { id }, word) => {
      const [made] = await records.directly<{ person: string }>(`with who as (insert into account (address) values ('${word}@example.com') returning id) insert into entry (company, account, name) select '${id}', id, 'Person ${word}' from who returning person`);
      return { key: made?.person ?? '', marks: [`Person ${word}`] };
    },
  },
};
/** A line with a name that no other company has. */
function inserted(table: string, columns: string, more = ''): Thing {
  return {
    make: async (records, { id }, word) => {
      const [made] = await records.directly<{ id: string }>(`insert into ${table} (company, ${columns}) values ('${id}', '${table} ${word}'${more && `, ${more}`}) returning id`);
      return { key: made?.id ?? '', marks: [`${table} ${word}`] };
    },
  };
}

/** How one door is tried. */
export interface Try {
  /** Which things are named by the keys in the address and in what is sent. A name in the address, such as ":company", is that thing by itself: then this is left out. */
  keys?: Record<string, string>;
  /** What is sent along, in the form the door knows. It gets a key for each name. */
  body?: (keys: Record<string, string>) => unknown;
  /** Only the first person of a company opens it, and only with a real sign-in. Where nobody can be one, it is tried from outside alone. test/guard.test.ts tries it open. */
  first?: true;
  /** Why nothing of a company is behind this door. Never for one with a key, nor for a list. What it answers is looked through all the same. */
  none?: string;
}
/** Every door of the server, by its pattern. A step adds its door here. One that is missing is red. */
export const TRIES: Record<string, Try> = {
  'GET /api/companies/:company': {},
  // Shut without the setting LOG_PAGE. test/log.test.ts tries them open.
  'GET /api/log': {},
  'PUT /api/log/keep': { body: () => ({ months: 12 }) },
  'GET /api/company/settings': {},
  'PUT /api/company/settings': { body: () => ({ setting: 'size', value: '1-10' }) },
  // It only refuses here, because other checks know these people by their names. test/setting-up.test.ts changes one.
  'PUT /api/company/your-name': { body: () => ({ name: ' ' }) },
  'GET /api/company/parts': {},
  'GET /api/company/belonging': {},
  'POST /api/company/places': { body: () => ({ id: randomUUID(), name: 'A place', country: 'GB', sure: true }), none: 'What it makes is the own company\'s, and it gives nothing back.' },
  'POST /api/company/legal-companies': { body: () => ({ id: randomUUID(), name: 'A legal company', country: 'GB', sure: true }), none: 'The same.' },
  'POST /api/company/teams': { first: true, keys: { above: 'team' }, body: ({ above }) => ({ id: randomUUID(), name: 'A team', above, sure: true }) },
  // With two keys: the one that is closed, and the one its people go to.
  'PUT /api/company/places/:place': { first: true, keys: { to: 'place' }, body: ({ to }) => ({ open: false, people: to }) },
  'PUT /api/company/legal-companies/:legalCompany': { first: true, keys: { to: 'legalCompany' }, body: ({ to }) => ({ open: false, people: to }) },
  'PUT /api/company/teams/:team': { first: true, keys: { above: 'team' }, body: ({ above }) => ({ above }) },
  'PUT /api/company/belonging/:person': { first: true, keys: { legalCompany: 'legalCompany', place: 'place', team: 'team' }, body: ({ legalCompany, place, team }) => ({ legalCompany, place, team }) },
  'GET /api/next': {},
  'PUT /api/next': { body: () => ({ thing: 'teams', away: true }) },
  'PUT /api/company/first-person': { body: () => ({ person: randomUUID() }), none: 'It gives nothing back. test/setting-up.test.ts hands over for real, and tries it with somebody of the other company.' },
  'POST /api/set-up/invitation': { body: () => ({ invitation: 'x'.repeat(43) }), none: 'It says something only to who has the key.' },
  'GET /api/set-up': { none: 'Their own answers, before there is a company.' },
  'PUT /api/set-up': { body: () => ({ size: '1-10' }), none: 'The same.' },
  'GET /api/countries': { none: 'The list of the countries, the same for everybody.' },
  'GET /api/greeting': { none: 'The same words for everybody.' },
  'POST /api/faults': { none: 'It takes kinds, places and counts, and gives nothing back.' },
  'GET /api/health': { none: 'One word for machines.' },
  'GET /api/health/records': { none: 'One word for machines.' },
  'GET /api/version': { none: 'Which commit runs, for machines.' },
  'GET /api/watch': { none: 'The page for us: the notes about the app itself.' },
  // Shut without the setting for trial emails. test/trial-emails.test.ts tries them open: then they stand in for every mailbox there is.
  'GET /api/emails': { none: 'Without its setting nothing is there.' },
  'POST /api/emails': { none: 'It asks for a test email from us, and gives nothing back.' },
  // Here nothing is signed in with a cookie, so these only refuse. test/guard.test.ts tries them as people who have really signed in.
  'GET /api/sign-in': { none: 'Who asks, and the names of their own companies.' },
  'POST /api/sign-in': { none: 'It says the same to everybody who has no code that fits.' },
  'POST /api/sign-in/code': { none: 'It says the same whoever asks, and for whichever address.' },
  'PUT /api/sign-in/company': { none: 'It gives nothing back.' },
  'POST /api/sign-out': { none: 'It gives nothing back.' },
  'GET /*': { none: 'The files of the page, the same for everybody.' },
};

const PERSON_OF = 'test-person-of';
/** For `startServer`: whoever asks says in the test which company they belong to. A sign-in takes the place of this. */
export const companyOf = ({ headers }: { headers: IncomingHttpHeaders }): string | undefined => headers[PERSON_OF]?.toString();

export interface Tried { door: string; says: string }
export interface Found { tried: Tried[]; wrong: string[] }
interface Server { address: string; doors: string[] }

/** Whether whoever asks for this company is its first person. Somebody whom the test only names is not. */
async function isItsFirst(address: string, { id }: KeptCompany): Promise<boolean> {
  const [who, settings] = await Promise.all(['/api/sign-in', '/api/company/settings'].map(async (path) => await (await fetch(address + path, { headers: { [PERSON_OF]: id } })).json() as { person?: string; first?: string }));
  return who?.person !== undefined && who.person === settings?.first;
}

/** Everything that stands in a company, whatever table it is in. */
async function standing(records: TryingRecords, { id }: KeptCompany): Promise<string> {
  const tables = await records.directly<{ name: string }>(`select a.attrelid::regclass::text as name from pg_attribute a join pg_class c on c.oid = a.attrelid
    where a.attname = 'company' and a.atttypid = 'uuid'::regtype and c.relkind = 'r' order by 1`);
  const lines = await Promise.all(tables.map(({ name }) => records.directly(`select '${name}' as table, t::text as line from ${name} t where company = '${id}' order by 2`)));
  return JSON.stringify([await records.directly(`select * from company where id = '${id}'`), ...lines]);
}

/**
 * Goes through every door the server has. `own` is the company of the one who asks, or undefined where nobody is signed in.
 * For each door real things are made in the `other` company, and that they are real is seen: its own person finds the door open with the same keys.
 */
export async function tryDoors({ address, doors }: Server, records: TryingRecords, own: KeptCompany | undefined, other: KeptCompany, tries = TRIES, things = THINGS): Promise<Found> {
  const tried: Tried[] = [];
  const wrong: string[] = [];
  // One of every kind stands in the other company, also for the doors that have no key, such as a list.
  const stands = (await Promise.all(Object.values(things).map((thing) => thing.make(records, other, randomUUID().slice(0, 8))))).flatMap(({ key, marks }) => [key, ...marks]);
  for (const door of [...doors].sort()) {
    const say = (why: string) => { wrong.push(`${door}: ${why}`); };
    const [method = '', pattern = ''] = door.split(' ');
    // A door that is asked for its head alone is the same door.
    const how = tries[door] ?? (method === 'HEAD' ? tries[`GET ${pattern}`] : undefined);
    if (!how) { say('nobody has said how this door is tried. Add it to apps/server/test/doors.ts.'); continue; }
    const inAddress = [...pattern.matchAll(/:(\w+)/g)].map(([, name = '']) => name);
    const kinds = { ...Object.fromEntries(inAddress.map((name) => [name, name])), ...how.keys };
    const names = Object.keys(kinds);
    if (how.none && names.length) { say('it has a key, so something of a company can be behind it. Say how it is tried, and not that there is nothing.'); continue; }
    const unknown = [...new Set(Object.values(kinds))].filter((kind) => !Object.hasOwn(things, kind));
    if (unknown.length) { say(`nobody has said how a real ${unknown.join(' and ')} is made. Add it to THINGS in apps/server/test/doors.ts.`); continue; }

    /** Asks as a person of one company, with these keys. The other company is named wherever somebody could try it: behind the address, beside it and in what is sent. */
    const ask = async (person: KeptCompany | undefined, keys: Record<string, string>, strange: string) => {
      const path = pattern.replace(/:(\w+)/g, (_, name: string) => keys[name] ?? '').replace('*', `companies/${strange}`);
      const sent = method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(how.body?.(keys) ?? { ...keys, company: strange });
      const answer = await fetch(`${address}${path}?company=${strange}&madav.company=${strange}`, {
        method, body: sent, redirect: 'manual',
        headers: { 'x-company': strange, company: strange, cookie: `company=${strange}; madav.company=${strange}`, ...(person && { [PERSON_OF]: person.id }), ...(sent && { 'content-type': 'application/json' }) },
      });
      const { date, ...headers } = Object.fromEntries(answer.headers);
      const whole = `${answer.status} ${JSON.stringify(headers)} ${await answer.text()}`;
      // What the person sent may come back to them. What is left tells one answer from another.
      return { status: answer.status, whole, plain: [...Object.values(keys), strange].reduce((text, key) => text.replaceAll(key, '…'), whole) };
    };
    const made = async (company: KeptCompany) => Object.fromEntries(await Promise.all(names.map(async (name) => [name, await things[kinds[name] ?? '']?.make(records, company, randomUUID().slice(0, 8))] as const))) as Record<string, { key: string; marks: string[] }>;
    const keysOf = (from: Record<string, { key: string }>) => Object.fromEntries(Object.entries(from).map(([name, { key }]) => [name, key]));

    const theirs = await made(other);
    const real = keysOf(theirs);
    const mine = own && names.length > 1 ? keysOf(await made(own)) : {};
    const marks = [...new Set([other.id, other.name, ...stands, ...Object.values(theirs).flatMap((one) => [one.key, ...one.marks])])];
    // All keys are the other company's. Where there are several, also each one alone among the person's own.
    const ways = [names, ...(own && names.length > 1 ? names.map((name) => [name]) : [])];
    let status = 0;
    for (const strange of ways) {
      const given = (key: (name: string) => string) => Object.fromEntries(names.map((name) => [name, strange.includes(name) ? key(name) : mine[name] ?? '']));
      const before = await standing(records, other);
      const there = await ask(own, given((name) => real[name] ?? ''), other.id);
      const never = await ask(own, given(() => randomUUID()), randomUUID());
      if (await standing(records, other) !== before) say('it changes something in the other company.');
      const out = marks.filter((mark) => there.whole.toLowerCase().includes(mark.toLowerCase()));
      if (out.length) say(`it gives out what only the other company has: ${out.join(', ')}.`);
      if (there.plain !== never.plain) say(`it answers "${there.plain}" for a thing of the other company, and "${never.plain}" for one that never was.`);
      if (names.length && there.status !== 404) say(`it answers with ${there.status} where a stranger has to get 404.`);
      status = there.status;
    }
    if (how.first && !await isItsFirst(address, other)) { tried.push({ door, says: `${status}, shut. Open for a first person who has really signed in: test/guard.test.ts` }); continue; }
    if (names.length) {
      // Last, because it may change or remove the thing. A door that is shut for its own people too has shown nothing.
      const open = await ask(other, real, other.id);
      if (open.status < 200 || open.status > 399) say(`it answers its own person with ${open.status} for the same keys, so nothing real was tried. THINGS has to make a real one, and TRIES has to name the right kind for each key.`);
    }
    tried.push({ door, says: names.length ? `${status}, shut. Open for its own person` : `${status}, nothing of the other company. ${how.none ?? ''}`.trim() });
  }
  for (const door of Object.keys(tries)) if (!doors.includes(door)) wrong.push(`${door}: the server does not have this door any more. Take it out of apps/server/test/doors.ts.`);
  return { tried, wrong };
}
