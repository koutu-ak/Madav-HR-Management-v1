// Every door asks who is there. Here people really sign in, and every door the server has is tried as each of them.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { once } from 'node:events';
import http from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { KeptCompany, TryingRecords } from '@madav-hr-management-v1/records';
import { isLogKeepAnswer, isElsewhereAnswer } from '@madav-hr-management-v1/shared';
import fastify from 'fastify';
import { openApp } from '../src/answering.ts';
import { comesFromUs, guardDoors, OPEN, WITHOUT_COMPANY } from '../src/open-doors.ts';
import type { RunningServer } from '../src/server.ts';
import { markOf } from '../src/who.ts';
import { later, openBrowser, signIn, startCopies, type Browser } from './browser.ts';
import { THINGS, TRIES, tryDoors } from './doors.ts';

let started: Awaited<ReturnType<typeof startCopies>>;
let trying: TryingRecords;
let server: RunningServer;
let copy: RunningServer;
let a: KeptCompany;
let b: KeptCompany;
let amina: Browser;
let chen: Browser;
before(async () => {
  started = await startCopies([{}, {}]);
  ({ trying, a, b } = started);
  [server, copy] = started.servers as [RunningServer, RunningServer];
  [amina, chen] = [openBrowser(server.address), openBrowser(server.address)];
  await signIn(amina, trying, 'amina@example.com');
  await signIn(chen, trying, 'chen@example.com');
});
after(() => started?.stop());

const NOTHING = { statusCode: 404, error: 'Not Found', message: 'This page does not exist.' };

/**
 * The check of the doors says in a heading for which company it asks. What stands here between takes that heading away, and puts the cookies of somebody
 * of that company in its place, who has really signed in. `nobody` are the cookies of whoever it names no company for.
 */
async function asPeople(people: Map<string, Browser>, nobody?: Browser) {
  const between = http.createServer((request, response) => {
    const { 'test-person-of': company, cookie, host, ...headers } = request.headers;
    const browser = company === undefined ? nobody : people.get(String(company));
    const own = [...(browser?.cookies ?? [])].map(([name, value]) => `${name}=${value}`);
    if (browser?.company) headers['madav-company'] = browser.company;
    if (browser?.person) headers['madav-person'] = browser.person;
    const asked = http.request(`${server.address}${request.url}`, { method: request.method, headers: { ...headers, origin: server.address, cookie: [cookie, ...own].filter(Boolean).join('; ') } }, (answer) => {
      response.writeHead(answer.statusCode ?? 500, answer.headers);
      answer.pipe(response);
    });
    request.pipe(asked);
  });
  await new Promise<void>((done) => { between.listen(0, '127.0.0.1', done); });
  return { address: `http://127.0.0.1:${(between.address() as AddressInfo).port}`, close: () => new Promise((done) => { between.closeAllConnections(); between.close(done); }) };
}
// With a real sign-in behind it, this door is open to who belongs to the company that is named, and "not there" to everybody else.
const tries = { ...TRIES, 'PUT /api/sign-in/company': { keys: { company: 'company' }, body: ({ company }: Record<string, string>) => ({ company }) } };

test('signed in, and signed in to the other company: every door the server has is tried with real sign-ins, and none gives anything of the other one', async (t) => {
  const between = await asPeople(new Map([[a.id, amina], [b.id, chen]]));
  try {
    for (const [own, other] of [[a, b], [b, a]] as const) {
      const { tried, wrong } = await tryDoors({ address: between.address, doors: server.doors }, trying, own, other, tries, THINGS);
      assert.deepEqual(wrong, []);
      assert.equal(tried.length, server.doors.length);
      // Here they are the first persons of their companies, so no door is left untried for its own person.
      assert.deepEqual(tried.filter(({ says }) => says.includes('really signed in')), []);
      // An email this has caused goes out beside the answering. Once it has, nothing in the company changes by itself any more.
      while ((await trying.directly("select from email where state = 'waiting'")).length) await wait(50);
      if (own === a) for (const { door, says } of tried) t.diagnostic(`  ${door}: ${says}`);
    }
    // They were really somebody all the time.
    for (const [browser, { name }] of [[amina, a], [chen, b]] as const) assert.equal(((await browser.ask('/api/sign-in')).is.company as { name: string }).name, name);
  } finally { await between.close(); }
});

test('not signed in, signed out a moment ago, and with a key nobody was given: every door that is not named as open is shut, and says what it says where nothing is', async (t) => {
  const never = await openBrowser(server.address).ask('/api/no/such/address');
  assert.deepEqual([never.status, never.is], [404, NOTHING]);
  await later(trying, 20);
  const bo = openBrowser(server.address);
  await signIn(bo, trying, 'bo@example.com');
  const out = bo.copy();
  assert.equal((await out.ask(`/api/companies/${a.id}`)).status, 200);
  await bo.ask('/api/sign-out', 'POST', { everywhere: false });
  const madeUp = openBrowser(server.address);
  for (const name of amina.cookies.keys()) madeUp.cookies.set(name, 'x'.repeat(43));
  // Somebody whose code was right, and who has not chosen a company yet.
  const eli = openBrowser(server.address);
  await signIn(eli, trying, 'eli@example.com');

  const shut = server.doors.filter((door) => !Object.hasOwn(OPEN, door.replace(/^HEAD/, 'GET')));
  assert.ok(shut.includes('GET /api/companies/:company') && shut.includes('GET /api/log') && shut.includes('PUT /api/log/keep') && shut.includes('GET /api/watch') && shut.includes('POST /api/sign-out'));
  for (const { address } of [server, copy]) for (const door of shut) {
    const [method = '', pattern = ''] = door.split(' ');
    const ask = (browser: Browser) => browser.ask(pattern.replace(':company', a.id), method, method === 'GET' || method === 'HEAD' ? undefined : { company: a.id, months: 12, everywhere: true }, {}, address);
    for (const [name, browser] of Object.entries({ nobody: openBrowser(server.address), out, madeUp })) {
      const answer = await ask(browser);
      assert.equal(answer.status, 404, `${door}, as ${name}`);
      if (method !== 'HEAD') assert.deepEqual(answer.is, NOTHING, `${door}, as ${name}`);
      const headings = ({ headers }: typeof answer) => [...headers.keys()].filter((one) => one !== 'keep-alive').sort();
      assert.deepEqual(headings(answer), headings(never), door);
    }
    if (!Object.hasOwn(WITHOUT_COMPANY, door)) assert.equal((await ask(eli)).status, 404, `${door}, without a company`);
  }
  t.diagnostic(`Shut: ${shut.join(', ')}`);
  assert.equal((await eli.ask('/api/sign-in')).is.state, 'signed-in');
});

test('the lists of the doors that are open name only doors the app has, each with a reason', () => {
  const trial = ['GET /api/trial', 'PUT /api/trial/day', 'GET /', 'GET /index.html'];   // there in the trial version alone
  for (const [door, why] of Object.entries({ ...OPEN, ...WITHOUT_COMPANY })) {
    assert.ok(server.doors.includes(door) || trial.includes(door), door);
    assert.ok(why.length > 10, door);
  }
});

test('no program of ours says by itself who asks: that way in is for tests alone', async () => {
  const src = new URL('../src/', import.meta.url);
  for (const file of (await fs.readdir(src)).filter((name) => name !== 'server.ts')) assert.doesNotMatch(await fs.readFile(new URL(file, src), 'utf8'), /\bcompanyOf\b/, file);
});

describe('a door that is added later', () => {
  /** An app with two doors: nobody has said of the first that it is open. */
  async function withDoors(who: () => Promise<{ company?: string } | undefined>) {
    const app = fastify();
    const faults: string[] = [];
    const whoCame = guardDoors(app as never, { faults: { report: (_, place) => { faults.push(place); return '123456'; } }, whoIs: who, carriesOurs: () => false });
    app.get('/api/new/:thing', async (request) => ({ came: whoCame(request as never)?.company }));
    app.put('/api/new/:thing', async (request) => ({ came: whoCame(request as never)?.company }));
    app.get('/api/greeting', async () => ({ open: true }));
    const ask = async (url: string, method: 'GET' | 'PUT' = 'GET') => { const { statusCode, body } = await app.inject({ url, method, ...(method === 'PUT' && { payload: { x: 1 } }) }); return [statusCode, JSON.parse(body)]; };
    return { ask, faults, close: () => app.close() };
  }
  test('is shut until somebody is signed in, and shut too while nobody can say it', async () => {
    let who: () => Promise<{ company?: string } | undefined> = async () => undefined;
    const app = await withDoors(() => who());
    try {
      assert.deepEqual(await app.ask('/api/new/1'), [404, NOTHING]);
      who = async () => ({});
      assert.deepEqual(await app.ask('/api/new/1'), [404, NOTHING]);
      who = async () => ({ company: 'one' });
      assert.deepEqual(await app.ask('/api/new/1'), [200, { came: 'one' }]);
      who = async () => { throw new Error('away'); };
      assert.deepEqual(await app.ask('/api/new/1'), [503, { state: 'away' }]);
      assert.deepEqual(app.faults, ['/api/new/:thing'], 'by its pattern, without what was asked for');
      assert.deepEqual(await app.ask('/api/greeting'), [200, { open: true }]);
    } finally { await app.close(); }
  });

  test('looks twice at whoever changes something: out, or in another company by the time all of it is there, they do not reach it', async () => {
    let times = 0;
    let second: { company?: string } | undefined;
    const app = await withDoors(async () => { times += 1; return times === 1 ? { company: 'one' } : second; });
    try {
      assert.deepEqual(await app.ask('/api/new/1', 'PUT'), [404, NOTHING]);
      assert.equal(times, 2);
      [times, second] = [0, { company: 'two' }];
      assert.deepEqual(await app.ask('/api/new/1', 'PUT'), [200, { came: 'two' }], 'what was seen last holds');
      times = 0;
      assert.deepEqual(await app.ask('/api/new/1'), [200, { came: 'one' }]);
      assert.equal(times, 1, 'reading is looked at once');
    } finally { await app.close(); }
  });
});

test('the page of somebody else can change nothing in the name of who is signed in: every door that changes something refuses it', async () => {
  const changing = server.doors.filter((door) => !/^(GET|HEAD) /.test(door));
  assert.ok(changing.length >= 6);
  const lines = async () => JSON.stringify([await trying.directly('select count(*) from log'), await trying.directly('select * from session order by mark'), await trying.directly('select * from log_keep'), await trying.directly('select count(*) from email_from_us')]);
  const before = await lines();
  for (const door of changing) {
    const [method = '', path = ''] = door.split(' ');
    const body = { address: 'amina@example.com', everywhere: true };
    for (const [from, headers] of Object.entries<Record<string, string>>({
      'another page': { 'sec-fetch-site': 'cross-site', origin: 'https://elsewhere.example.com' },
      'a neighbour': { 'sec-fetch-site': 'same-site' },
      'an older browser': { origin: 'https://elsewhere.example.com' },
      'a page without a name': { origin: 'null' },
      'nobody says where from': { origin: '' },
    })) {
      const answer = await amina.copy().ask(path, method, body, headers);
      assert.deepEqual([answer.status, answer.is], [403, { statusCode: 403, error: 'Forbidden' }], `${door} from ${from}`);
    }
  }
  assert.equal(await lines(), before);
  assert.equal((await amina.ask('/api/log/keep', 'PUT', { months: 24 }, { 'sec-fetch-site': 'same-origin' })).status, 200);

  const from = (headers: Record<string, string>, ours = false, method = 'POST') => comesFromUs({ method, headers: { host: 'hr.example.com', ...headers } }, ours);
  assert.ok(from({ 'sec-fetch-site': 'same-origin' }, true) && from({ origin: 'https://hr.example.com' }, true) && from({}, false) && from({ origin: 'https://elsewhere.example.com' }, true, 'GET'));
  assert.ok(!from({}, true) && !from({ origin: 'https://hr.example.com.elsewhere.example.com' }) && !from({ origin: 'https://elsewhere.example.com' }) && !from({ 'sec-fetch-site': 'cross-site', origin: 'https://hr.example.com' }));
});

/** Begins a question by hand, and sends its second half later. Gives back what came. */
async function inTwoHalves(browser: Browser, path: string, body: string, between: () => Promise<unknown>, method = 'PUT'): Promise<{ status: number; text: string }> {
  const { port, hostname, host } = new URL(server.address);
  const line = connect(Number(port), hostname);
  let came = '';
  line.on('data', (part: Buffer) => { came += part.toString(); });
  const ended = once(line, 'close');
  await once(line, 'connect');
  line.write(`${method} ${path} HTTP/1.1\r\nhost: ${host}\r\norigin: ${server.address}\r\nmadav-company: ${browser.company}\r\nmadav-person: ${browser.person}\r\ncookie: ${[...browser.cookies].map(([name, value]) => `${name}=${value}`).join('; ')}\r\ncontent-type: application/json\r\ncontent-length: ${body.length}\r\nconnection: close\r\n\r\n${body.slice(0, 4)}`);
  await wait(200);
  await between();
  line.write(body.slice(4));
  await ended;
  return { status: Number(/^HTTP\/1\.1 (\d+)/.exec(came)?.[1]), text: came };
}
const kept = async (company: KeptCompany) => (await trying.directly<{ months: number }>(`select months from log_keep where company = '${company.id}'`))[0]?.months;

test('a question that was begun, and whose rest comes after signing out, does nothing: it is looked at again when all of it is there', async () => {
  await later(trying, 20);
  const [phone, computer] = [openBrowser(server.address), openBrowser(server.address)];
  await signIn(phone, trying, 'chen@example.com');
  await signIn(computer, trying, 'chen@example.com');
  const before = await kept(b);
  assert.equal((await inTwoHalves(phone, '/api/log/keep', '{"months":60}', async () => undefined)).status, 200, 'as it is without signing out');
  assert.equal(await kept(b), 60);
  const { status, text } = await inTwoHalves(phone, '/api/log/keep', '{"months":36}', () => computer.ask('/api/sign-out', 'POST', { everywhere: true }));
  assert.equal(status, 404);
  assert.match(text, /This page does not exist/);
  assert.equal(await kept(b), 60);
  await trying.directly(`update log_keep set months = ${before ?? 24} where company = '${b.id}'`);
  await later(trying, 20);
  await signIn(chen, trying, 'chen@example.com');
});

test('signed out between the door and the act: the act itself looks once more, nothing is done, and it is no fault', async () => {
  await later(trying, 20);
  await trying.directly('truncate fault');
  const own = openBrowser(server.address);
  await signIn(own, trying, 'amina@example.com');
  const before = await kept(a);
  // Somebody else holds the sign-in in the records, and ends it half a second later. The question comes through the door meanwhile.
  const mark = `decode('${markOf(own.cookies.get('madav-session') ?? '').toString('hex')}', 'hex')`;
  const ends = trying.directly(`begin; select from session where mark = ${mark} for update; select pg_sleep(0.6); delete from session where mark = ${mark}; commit`);
  await wait(200);
  const answer = await own.ask('/api/log/keep', 'PUT', { months: 60 });
  await ends;
  assert.deepEqual([answer.status, answer.is], [404, NOTHING]);
  assert.equal(answer.headers.get('fault-number'), null);
  assert.equal(await kept(a), before);
  assert.deepEqual(await trying.directly('select * from fault'), []);
});

test('a question that only drips in is cut off, with and without the lock in front. A connection on which nobody asks stays open', async () => {
  for (const inFront of [undefined, () => true]) {
    const app = openApp({ addPlace: () => undefined, note: () => '123456', report: () => '123456' }, inFront, 1500);
    app.post('/api/x', async () => ({}));
    const { port } = new URL(await app.listen({ host: '127.0.0.1', port: 0 }));
    try {
      const line = connect(Number(port), '127.0.0.1');
      let came = '';
      line.on('data', (part: Buffer) => { came += part.toString(); });
      line.on('error', () => undefined);
      const began = Date.now();
      line.write('POST /api/x HTTP/1.1\r\nhost: x\r\ncontent-type: application/json\r\ncontent-length: 100\r\n\r\n{');
      const drips = setInterval(() => line.write(' '), 200);
      await once(line, 'close');
      clearInterval(drips);
      assert.match(came, /^HTTP\/1\.1 408 /);
      assert.ok(Date.now() - began < 5000, `${Date.now() - began}`);

      const idle = connect(Number(port), '127.0.0.1');
      let heard = '';
      idle.on('data', (part: Buffer) => { heard += part.toString(); });
      const ask = async (times: number) => { idle.write('POST /api/x HTTP/1.1\r\nhost: x\r\ncontent-length: 0\r\n\r\n'); for (let i = 0; i < 100 && (heard.match(/HTTP\/1\.1 200/g)?.length ?? 0) < times; i += 1) await wait(20); };
      await ask(1);
      await wait(3500);
      await ask(2);
      assert.equal(heard.match(/HTTP\/1\.1 200/g)?.length, 2, 'longer than the limit for one question');
      idle.destroy();
    } finally { await app.close(); }
  }
  const real = openApp({ addPlace: () => undefined, note: () => '123456', report: () => '123456' });
  assert.equal(real.server.requestTimeout, 15_000);
  await real.close();
});

test('somebody went over to another company in a second window: what is pressed in the first one, which still shows the old company, is done nowhere', async () => {
  await later(trying, 20);
  await trying.directly("update entry set person = person; insert into log_keep (company, months) select id, 24 from company on conflict do nothing");
  const first = openBrowser(server.address);
  await signIn(first, trying, 'eli@example.com');
  await first.chooses(a.id);
  const second = first.copy();
  assert.equal((await first.ask(`/api/companies/${a.id}`)).status, 200);
  await second.chooses(b.id);
  const before = [await kept(a), await kept(b), JSON.stringify(await trying.directly('select count(*) from log'))];
  // Every door that is not open to all.
  const shut = server.doors.filter((door) => !Object.hasOwn(OPEN, door.replace(/^HEAD/, 'GET')));
  assert.ok(shut.length >= 9);
  const body = { months: 60, everywhere: true, company: a.id };
  for (const door of shut) {
    const [method = '', pattern = ''] = door.split(' ');
    const path = pattern.replace(':company', b.id);
    const reads = method === 'GET' || method === 'HEAD';
    const answer = await first.ask(path, method, reads ? undefined : body);
    assert.equal(answer.status, 409, door);
    if (method !== 'HEAD') assert.deepEqual(answer.is, { state: 'other-company' }, door);
    assert.ok(method === 'HEAD' || isElsewhereAnswer(answer.is));
    // A change that does not say which company its page shows is refused as well. A question without it is not: somebody can open it by hand.
    const silent = second.copy();
    silent.company = undefined;
    if (!reads) assert.equal((await silent.ask(path, method, body)).status, 409, `${door}, without the heading`);
  }
  assert.deepEqual([await kept(a), await kept(b), JSON.stringify(await trying.directly('select count(*) from log'))], before);
  await first.loads();
  assert.equal((await first.ask(`/api/companies/${b.id}`)).status, 200, 'loaded anew, it shows the other one');
  // Before one is chosen the page shows none, and says that too.
  const early = openBrowser(server.address);
  await later(trying, 20);
  await signIn(early, trying, 'eli@example.com');
  const early_ = early.copy();
  await early.chooses(a.id);
  assert.equal((await early_.ask('/api/sign-in/company', 'PUT', { company: b.id })).status, 409);
  assert.equal(((await early.ask('/api/sign-in')).is.company as { id: string }).id, a.id);
});

test('somebody else signed in in a second window of the same browser: nothing that is pressed in the first one is done in their name, at any door', async () => {
  await later(trying, 20);
  const first = openBrowser(server.address);
  await signIn(first, trying, 'bo@example.com');
  const page = { company: first.company, person: first.person };
  await later(trying, 20);
  await signIn(first, trying, 'amina@example.com');
  assert.equal(first.company, page.company, 'in the same company');
  assert.notEqual(first.person, page.person);
  const now = { company: first.company, person: first.person };
  Object.assign(first, page);
  const lines = async () => JSON.stringify([await trying.directly('select company, number, kind, who_name from log order by 1, 2'), await kept(a), await trying.directly('select mark, account, company from session order by mark')]);
  const before = await lines();
  const body = { months: 60, everywhere: true, company: a.id };
  for (const door of server.doors.filter((one) => !Object.hasOwn(OPEN, one.replace(/^HEAD/, 'GET')))) {
    const [method = '', pattern = ''] = door.split(' ');
    const path = pattern.replace(':company', a.id);
    const reads = method === 'GET' || method === 'HEAD';
    const answer = await first.ask(path, method, reads ? undefined : body);
    assert.equal(answer.status, 409, door);
    if (method !== 'HEAD') assert.deepEqual(answer.is, { state: 'other-person' }, door);
    const silent = first.copy();
    silent.person = undefined;
    if (!reads) assert.equal((await silent.ask(path, method, body)).status, 409, `${door}, without the heading`);
  }
  assert.equal(await lines(), before, 'nothing was done, and no line says that somebody did it');
  // The key it names is the person's in that company, and not that of the account.
  const accounts = (await trying.directly<{ id: string }>('select id from account')).map(({ id }) => id);
  assert.ok(now.person && !accounts.includes(now.person));
  assert.deepEqual(await trying.directly(`select name from entry where person = '${now.person}'`), [{ name: 'Amina Example' }]);
  Object.assign(first, now);
  assert.equal((await first.ask('/api/sign-out', 'POST', { everywhere: false })).status, 200);
});

test('no other page can show ours inside itself', async () => {
  for (const where of ['/', '/people', '/api/sign-in', '/api/no/such/address']) assert.equal((await openBrowser(server.address).ask(where, 'GET', undefined, { accept: 'text/html' })).headers.get('content-security-policy'), "frame-ancestors 'none'", where);
});

test('the log opens for the first person of a made-up company alone, and its owner hears when it gets shorter', async () => {
  await later(trying, 20);
  const bo = openBrowser(server.address);
  await signIn(bo, trying, 'bo@example.com');
  assert.deepEqual([(await bo.ask('/api/log')).is, (await bo.ask('/api/log/keep', 'PUT', { months: 12 })).status], [NOTHING, 404]);
  const log = (await amina.ask('/api/log')).is as { lines: { kind: string; who: string }[] };
  assert.ok(log.lines.some(({ kind, who }) => kind === 'signed-in' && who === 'Bo Example'));
  assert.ok(!JSON.stringify(log).includes('Chen'));
  await trying.directly('truncate email, email_from_us, email_turn');
  assert.equal((await chen.ask('/api/log/keep', 'PUT', { months: 6 })).is.state, 'changed');
  assert.deepEqual(await trying.directly('select address, kind from email'), [{ address: 'chen@example.com', kind: 'log-keep-shorter' }]);
  // Somebody real, in a company whose first person they are: nobody has given them the right to it.
  const [real] = await trying.directly<{ id: string }>("insert into company (name) values ('Real & Sons') returning id");
  await trying.directly(`insert into account (address) values ('real@example.com'); insert into entry (company, account, name) select '${real?.id}', id, 'Real Example' from account where address = 'real@example.com'`);
  const person = openBrowser(server.address);
  await signIn(person, trying, 'real@example.com');
  assert.equal((await person.ask(`/api/companies/${real?.id}`)).status, 200);
  assert.equal((await person.ask('/api/log')).status, 404);
});

test('the records go away: who was signed in learns that, the page for us still opens for them alone, and nobody is signed out by it', async () => {
  assert.equal((await chen.ask('/api/watch')).status, 200);
  await trying.away();
  try {
    assert.deepEqual([(await chen.ask(`/api/companies/${b.id}`)).is, (await chen.ask(`/api/companies/${b.id}`)).status], [{ state: 'away' }, 503]);
    assert.deepEqual([(await chen.ask('/api/sign-in')).is, (await openBrowser(server.address).ask('/api/sign-in')).is], [{ state: 'away' }, { state: 'nobody', trialEmails: true }]);
    const keep = await chen.ask('/api/log/keep', 'PUT', { months: 24 });
    assert.deepEqual([keep.status, keep.is], [503, { state: 'away' }]);
    assert.ok(isLogKeepAnswer(keep.is), 'the page knows this answer, and says that nothing was changed');
    assert.equal((await chen.ask('/api/watch')).status, 200);
    assert.equal((await openBrowser(server.address).ask('/api/watch')).status, 404);
    const unknown = openBrowser(server.address);
    unknown.cookies.set('madav-session', 'x'.repeat(43));
    assert.equal((await unknown.ask('/api/watch')).status, 503);
    const out = await chen.ask('/api/sign-out', 'POST', { everywhere: false });
    assert.deepEqual([out.status, out.is], [503, { state: 'away' }]);
  } finally { await trying.back(); }
  assert.equal((await chen.ask('/api/sign-in')).is.state, 'signed-in');
});
