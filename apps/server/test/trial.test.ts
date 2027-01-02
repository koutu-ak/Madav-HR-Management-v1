// The trial version and the real app, side by side on the same kind of records: what the one setting brings, and that without it none of it is there.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { connect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { madeUp, startTryingRecords, type TryingRecords } from '@madav-hr-management-v1/records';
import type { TrialAnswer } from '@madav-hr-management-v1/shared';
import { readSettings, startServer, type RunningServer } from '../src/index.ts';
import { openBrowser, signIn } from './browser.ts';

const PASSWORD = 'the-long-password';
const basic = (password: string) => `Basic ${Buffer.from(`amina:${password}`).toString('base64')}`;
const PAGE = '<!doctype html><html><head><title>x</title></head><body>The page.</body></html>';
type Shown = Extract<TrialAnswer, { state: 'trial' }>;

let folder: string;
let trying: TryingRecords;
let trial: RunningServer;
let real: RunningServer;
const settings = (more: Record<string, string> = {}) => readSettings({ DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: folder, ...more });
const TRIAL = { TRIAL: 'on', TRIAL_PEOPLE: `Amina: ${PASSWORD}` };
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), PAGE);
  trying = await startTryingRecords();
  trial = await startServer(settings(TRIAL), { log: false });
  for (let i = 0; i < 100 && (await ask(trial, '/api/trial')).status !== 200; i += 1) await new Promise((next) => { setTimeout(next, 50); });
  real = await startServer(settings({ LOG_PAGE: 'on', WATCH_PAGE: 'on' }), { log: false });
});
after(async () => {
  await trial?.close();
  await real?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

const ask = (server: RunningServer, where: string, { method = 'GET', body, cookie, person, password = PASSWORD }: { method?: string; body?: unknown; cookie?: string; person?: string; password?: string } = {}) => fetch(server.address + where, {
  method,
  headers: { accept: 'text/html', ...(password && { authorization: basic(password) }), ...(cookie && { cookie, origin: server.address, 'madav-company': madeUp[0]?.id ?? '', ...(person && { 'madav-person': person }) }), ...(body !== undefined && { 'content-type': 'application/json' }) },
  body: body === undefined ? undefined : JSON.stringify(body),
});
/** The cookies of somebody who has signed in to the trial version. */
const signedIn = async (address: string) => {
  const browser = openBrowser(trial.address, { authorization: basic(PASSWORD) });
  await signIn(browser, trying, address);
  return [...browser.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
};
const put = async (where: string, body: unknown, cookie?: string) => {
  const answer = await ask(trial, where, { method: 'PUT', body, cookie });
  return { status: answer.status, cookie: answer.headers.get('set-cookie')?.match(/madav-trial-person=[^;]*/)?.[0] ?? '', shown: await answer.json() as Shown };
};

test('every door of the trial version is shut without a name and with a wrong one, and open with the right one. Two are open to anybody', async (t) => {
  const open: string[] = [];
  for (const door of trial.doors) {
    const [method = '', pattern = ''] = door.split(' ');
    const where = pattern.replace(/:\w+/g, 'x').replace('*', 'people');
    const sent = ['GET', 'HEAD'].includes(method) ? {} : { body: {} };
    const none = await ask(trial, where, { method, ...sent, password: '' });
    if (none.status !== 401) { open.push(door); continue; }
    if (method !== 'HEAD') assert.equal(await none.text(), 'A name and a password are needed here.', door);
    assert.notEqual((await ask(trial, where, { method, ...sent })).status, 401, door);
  }
  // A few wrong ones alone: more are slowed down, which has its own test.
  for (const where of ['/', '/api/log', '/people', '/api/nothing']) assert.equal((await ask(trial, where, { password: 'a-wrong-password' })).status, 401, where);
  assert.deepEqual(open.sort(), ['GET /api/health', 'GET /api/version', 'HEAD /api/health', 'HEAD /api/version']);
  assert.ok(trial.doors.length > 20);
  t.diagnostic(`${trial.doors.length} doors tried`);
  // What no door of the app ever sees: an address that cannot be read, and one written whole.
  for (const line of ['GET /%E0%A4%A HTTP/1.1', `GET ${trial.address}/api/health HTTP/1.1`, 'OPTIONS * HTTP/1.1']) {
    const { hostname, port } = new URL(trial.address);
    const said = await new Promise<string>((done, fail) => {
      const socket = connect(Number(port), hostname, () => socket.end(`${line}\r\nHost: x\r\nConnection: close\r\n\r\n`));
      let all = '';
      socket.on('data', (part) => { all += part; }).on('end', () => done(all)).on('error', fail);
    });
    assert.match(said, /^HTTP\/1\.1 401 /, line);
  }
});

test('without the setting nothing of it is there: no door, no mark in the page, no lock, and nobody is anybody', async () => {
  for (const door of trial.doors.filter((one) => one.includes('/api/trial'))) {
    const [method = '', where = ''] = door.split(' ');
    assert.ok(!real.doors.includes(door), door);
    assert.equal((await ask(real, where, { method, ...(method === 'PUT' && { body: { ahead: 1 } }) })).status, 404, door);
  }
  assert.deepEqual(trial.doors.filter((door) => !real.doors.includes(door)).sort(), [
    'GET /', 'GET /api/trial', 'GET /index.html', 'HEAD /', 'HEAD /api/trial', 'HEAD /index.html', 'POST /api/trial/invitation', 'PUT /api/trial/day',
  ]);
  for (const where of ['/', '/trial', '/index.html', '/nowhere']) {
    assert.equal(await (await ask(real, where, { password: '' })).text(), PAGE, where);
    assert.match(await (await ask(trial, where)).text(), /^<!doctype html><html><head><meta name="madav-trial" content="on"><title>/, where);
  }
  const [company] = madeUp;
  const cookie = `madav-trial-person=${company?.people[0]?.id}`;
  assert.equal((await ask(trial, `/api/companies/${company?.id}`, { cookie })).status, 404, 'the cookie of before there was a sign-in');
  assert.equal((await ask(real, `/api/companies/${company?.id}`, { cookie })).status, 404);
  assert.equal((await ask(real, '/api/log', { cookie })).status, 404);
});

test('one is who one chooses: the own company and its log are there, no other is, and the log says it', async () => {
  const [bakery, travel] = madeUp;
  assert.ok(bakery && travel && bakery.people[1]);
  assert.equal((await ask(trial, `/api/companies/${bakery.id}`)).status, 404, 'nobody yet');
  const first = await signedIn('amina@example.com');
  const cookie = await signedIn('bo@example.com');
  const shown = await (await ask(trial, '/api/trial', { cookie })).json() as Shown;
  assert.equal(shown.me, bakery.people[1].id);
  assert.deepEqual(shown.people.map(({ name }) => name), madeUp.flatMap(({ people }) => people.map(({ name }) => name)));
  assert.deepEqual(await (await ask(trial, `/api/companies/${bakery.id}`, { cookie })).json(), { state: 'company', name: bakery.name });
  assert.equal((await ask(trial, `/api/companies/${travel.id}`, { cookie })).status, 404);
  // The log opens for the first person of the company alone, until there are rights.
  assert.equal((await ask(trial, '/api/log', { cookie })).status, 404);
  const log = await (await ask(trial, '/api/log', { cookie: first })).json() as { lines: { who: string; kind: string }[] };
  assert.deepEqual([log.lines[0]?.who, log.lines[0]?.kind], [bakery.people[1].name, 'signed-in']);
  const gone = await put('/api/trial/person', { person: bakery.people[1].id });
  assert.deepEqual([gone.status, gone.cookie], [404, '']);
  const out = await ask(trial, '/api/sign-out', { method: 'POST', body: { everywhere: false }, cookie, person: shown.me });
  assert.match(out.headers.get('set-cookie') ?? '', /madav-session=;/);
  assert.equal((await (await ask(trial, '/api/trial', { cookie })).json() as Shown).me, undefined);
});

describe('the day', () => {
  const ahead = async () => { const { now, ahead: days } = await (await ask(trial, '/api/trial')).json() as Shown; return [days, Math.round((Date.parse(now) - Date.now()) / 86_400_000) + 0]; };

  test('it goes forward for everybody, and back to today. Nothing else is taken', async () => {
    assert.deepEqual(await ahead(), [0, 0]);
    assert.equal((await put('/api/trial/day', { ahead: 40 })).shown.ahead, 40);
    assert.deepEqual(await ahead(), [40, 40]);
    for (const wrong of [{ ahead: -1 }, { ahead: 3651 }, { ahead: 1.5 }, { ahead: '5' }, {}, { ahead: 1, x: 1 }, 7]) assert.equal((await put('/api/trial/day', wrong)).status, 400, JSON.stringify(wrong));
    assert.deepEqual(await ahead(), [40, 40]);
    assert.equal((await put('/api/trial/day', { ahead: 0 })).status, 200);
    assert.deepEqual(await ahead(), [0, 0]);
  });

  test('the real app on records whose day was moved: how long the log is kept stands there by the clock. In the trial version it follows', async () => {
    const [company] = madeUp;
    const person = company?.people[0];
    assert.ok(company && person);
    const cookie = await signedIn('amina@example.com');
    const byHand = await startServer(settings({ LOG_PAGE: 'on' }), { log: false, companyOf: () => company.id, personOf: () => person });
    try {
      assert.equal((await ask(trial, '/api/log/keep', { method: 'PUT', body: { months: 6 }, cookie, person: person.id })).status, 200);
      await put('/api/trial/day', { ahead: 31 });
      const keep = async (server: RunningServer) => (await (await ask(server, '/api/log', { cookie })).json() as { keep: { months: number } }).keep.months;
      assert.deepEqual([await keep(trial), await keep(byHand)], [6, 24]);
    } finally { await byHand.close(); await put('/api/trial/day', { ahead: 0 }); }
  });

  test('the records are away: nothing is changed, and it is said with a number', async () => {
    await trying.away();
    try {
      for (const [where, body] of [['/api/trial/day', { ahead: 5 }], ['/api/sign-in/code', { address: 'amina@example.com' }]] as const) {
        const answer = await ask(trial, where, { method: where === '/api/trial/day' ? 'PUT' : 'POST', body });
        assert.deepEqual([answer.status, await answer.json(), answer.headers.get('set-cookie')?.includes('madav-session') ?? false], [503, { state: 'away' }, false], where);
        assert.match(answer.headers.get('fault-number') ?? '', /^\d{6}$/);
      }
    } finally { await trying.back(); }
    assert.deepEqual(await ahead(), [0, 0]);
  });
});

describe('the settings', () => {
  const real = { SHAPE_DATABASE_URL: 'postgres://owner:very-hidden@127.0.0.1:1/x', HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: '/nowhere' };
  const whole = { ...real, APP_PASSWORD: 'AbC+/dEfGhIjKlMnOpQrStUv=' };

  test('with the password of its role the app works its own address out', () => {
    const { databaseUrl, shapeUrl, appPassword } = readSettings(whole);
    assert.deepEqual([shapeUrl, appPassword], [whole.SHAPE_DATABASE_URL, whole.APP_PASSWORD]);
    const { username, password, host, pathname } = new URL(databaseUrl);
    assert.deepEqual([username, decodeURIComponent(password), host, pathname], ['madav_app', whole.APP_PASSWORD, '127.0.0.1:1', '/x']);
    assert.throws(() => readSettings({ ...whole, SHAPE_DATABASE_URL: undefined }), /SHAPE_DATABASE_URL is missing/);
    assert.throws(() => readSettings({ ...whole, APP_PASSWORD: 'too-short' }), (fault: Error) => /APP_PASSWORD is not right/.test(fault.message) && !fault.message.includes('too-short'));
    assert.throws(() => readSettings({ ...whole, DATABASE_URL: 'postgres://a@b/c' }), /DATABASE_URL and APP_PASSWORD are both there/);
  });

  test('one setting makes it the trial version, and switches its pages on. Names without it stop the start, or the door would stand open', () => {
    const { trial: none, watchPage, logPage } = readSettings(whole);
    assert.deepEqual([none, watchPage, logPage], [undefined, undefined, undefined]);
    const on = readSettings({ ...whole, TRIAL: 'on' });
    assert.deepEqual([on.trial, on.watchPage, on.logPage], [{ people: [] }, true, true]);
    for (const off of [undefined, '', 'off']) assert.throws(() => readSettings({ ...whole, TRIAL: off, TRIAL_PEOPLE: 'amina: the-long-password' }), (fault: Error) => /TRIAL_PEOPLE is there, and TRIAL is not "on"/.test(fault.message) && !fault.message.includes('the-long'));
    assert.throws(() => readSettings({ ...whole, TRIAL: 'yes' }), /TRIAL is not right/);
    assert.throws(() => readSettings({ ...whole, TRIAL: 'on', TRIAL_PEOPLE: 'amina: hidden' }), (fault: Error) => /TRIAL_PEOPLE is not right/.test(fault.message) && !fault.message.includes('hidden'));
    assert.throws(() => readSettings({ DATABASE_URL: 'postgres://a@b/c', HOST: 'x', PORT: '1', PAGE_FOLDER: 'x', TRIAL: 'on' }), /The trial version needs it/);
  });

  test('the commit comes from either name, and anything else is none', () => {
    assert.equal(readSettings({ ...whole, RENDER_GIT_COMMIT: 'a'.repeat(40) }).commit, 'a'.repeat(40));
    assert.equal(readSettings({ ...whole, COMMIT: 'b'.repeat(40), RENDER_GIT_COMMIT: 'a'.repeat(40) }).commit, 'b'.repeat(40));
    for (const commit of ['', 'main', '<b>']) assert.equal(readSettings({ ...whole, COMMIT: commit }).commit, undefined);
  });
});
