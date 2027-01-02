// Setting up a company through the doors of the server, as people do it: with a link, a code and three questions. The trial version makes the invitations, and the real app has no such door.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { madeUp, openInvitations, openRecords, startTryingRecords, type KeptCompany, type TryingRecords } from '@madav-hr-management-v1/records';
import { followsFrom } from '@madav-hr-management-v1/rules';
import { invitationKeyOf } from '@madav-hr-management-v1/shared';
import { readSettings, startServer, type RunningServer } from '../src/index.ts';
import { openApp } from '../src/answering.ts';
import { invite } from '../src/inviting.ts';
import { OPEN_IN_TRIAL } from '../src/open-doors.ts';
import { countDoors, placeOf, slowDown } from '../src/places.ts';
import { addSettingsDoors } from '../src/settings-doors.ts';
import { newest, openBrowser, signIn, startCopies, type Browser } from './browser.ts';
import { readRender } from './render.ts';

const run = promisify(execFile);
let started: Awaited<ReturnType<typeof startCopies>>;
let trying: TryingRecords;
let server: RunningServer;
let copy: RunningServer;
let a: KeptCompany;
let b: KeptCompany;
/** The made-up people, signed in once. Each test gets a browser of its own with their sign-in. */
const signedIn = new Map<string, Browser>();
const everybodySignsIn = async () => {
  await Promise.all(['amina', 'bo', 'chen', 'dita'].map(async (name) => {
    const browser = openBrowser(server.address);
    await signIn(browser, trying, `${name}@example.com`);
    signedIn.set(name, browser);
  }));
};
const as = (name: string): Browser => { const browser = signedIn.get(name); assert.ok(browser, name); return browser.copy(); };

const keyFor = async (address: string) => invitationKeyOf((await invite(openInvitations(trying.shapeAddress), address, server.address)).link) ?? '';
/** Presses the link, types the code, and is at the first question. */
async function comes(address: string, key?: string): Promise<Browser> {
  const browser = openBrowser(server.address);
  const invitation = key ?? await keyFor(address);
  assert.deepEqual((await browser.ask('/api/set-up/invitation', 'POST', { invitation })).is, { state: 'holds', address });
  assert.equal((await browser.ask('/api/sign-in/code', 'POST', { address, invitation })).is.state, 'sent');
  assert.equal((await browser.ask('/api/sign-in', 'POST', { code: (await newest(trying, address))?.code, own: false })).is.state, 'signed-in');
  await browser.loads();
  return browser;
}
const answers = async (browser: Browser, name: string) => {
  await browser.ask('/api/set-up', 'PUT', { name });
  await browser.ask('/api/set-up', 'PUT', { country: 'SG' });
  const last = await browser.ask('/api/set-up', 'PUT', { size: '1-10' });
  await browser.loads();
  return last;
};

// Most of the time goes by waiting for answers about signing in, which all take as long. So these run beside each other, each with people of its own.
describe('setting up', { concurrency: true }, () => {
  before(async () => {
    started = await startCopies([{}, { frontDoors: 1 }]);
    ({ trying, a, b } = started);
    [server, copy] = started.servers as [RunningServer, RunningServer];
    await everybodySignsIn();
  });
  after(() => started?.stop());


test('a link, a code and three questions: the company is there, empty, and sees nothing of any other', async () => {
  const browser = await comes('fay@example.com');
  const who = (await browser.ask('/api/sign-in')).is;
  assert.deepEqual([who.state, who.companies, who.setsUp, who.company], ['signed-in', [], true, undefined]);
  assert.deepEqual((await browser.ask('/api/set-up')).is, { state: 'question', question: 'name', answers: {} });
  assert.ok(((await browser.ask('/api/countries')).is.countries as unknown[]).length > 240);
  // Until there is a company, every door of one is shut.
  for (const door of ['/api/log', '/api/next', '/api/company/settings', `/api/companies/${a.id}`]) assert.equal((await browser.ask(door)).status, 404, door);
  for (const wrong of [{ country: 'XX' }, { country: 'US' }, { country: 'US', zone: 'Europe/Paris' }, { name: ' ' }, { size: '7' }, {}, { name: 'X', more: 1 }]) assert.equal((await browser.ask('/api/set-up', 'PUT', wrong)).status, 400, JSON.stringify(wrong));
  assert.deepEqual((await answers(browser, 'Blue Kettle')).is, { state: 'made' });

  const is = (await browser.ask('/api/sign-in')).is as { company: KeptCompany; name: string };
  assert.deepEqual([is.company.name, is.name], ['Blue Kettle', 'fay']);
  // Nobody of another company finds it, and they find no other.
  const [amina, chen] = [as('amina'), as('chen')];
  for (const other of [amina, chen]) for (const door of [`/api/companies/${is.company.id}`]) assert.equal((await other.ask(door)).status, 404);
  for (const other of [a, b]) assert.equal((await browser.ask(`/api/companies/${other.id}`)).status, 404);
  for (const door of ['/api/log', '/api/next', '/api/company/settings', '/api/sign-in']) {
    const all = JSON.stringify((await browser.ask(door)).is);
    for (const word of [a.id, a.name, b.id, b.name, 'Amina', 'Chen']) assert.ok(!all.includes(word), `${door}: ${word}`);
    for (const other of [amina, chen]) assert.ok(!JSON.stringify((await other.ask(door)).is).includes('Blue Kettle'), door);
  }
  // The log opens for the first person of a real company, as it does for those that are made up.
  assert.deepEqual(((await browser.ask('/api/log')).is.lines as { kind: string }[]).map(({ kind }) => kind), ['let-in', 'company-set-up']);
});

test('the last answer pressed ten times at once, in two tabs and two copies of the app, makes one company. One press hears that it made it, and no other does', async () => {
  const browser = await comes('ten@example.com');
  await browser.ask('/api/set-up', 'PUT', { name: 'Ten' });
  await browser.ask('/api/set-up', 'PUT', { country: 'SG' });
  const said = await Promise.all(Array.from({ length: 10 }, (_, i) => browser.copy().ask('/api/set-up', 'PUT', { size: '1-10' }, {}, (i % 2 ? copy : server).address)));
  assert.equal((await trying.directly("select from legal_company where name = 'Ten'")).length, 1);
  // Whoever came after the page knew its company is told that it shows an older one, and looks again.
  assert.equal(said.filter(({ is }) => is.state === 'made').length, 1);
  for (const { status, is } of said) assert.ok((status === 200 && ['made', 'nothing'].includes(String(is.state))) || (status === 409 && is.state === 'other-company'), `${status} ${JSON.stringify(is)}`);
});

test('a used link, a made-up one and one that was taken back: each says so, and the same email is led to the company it has', async () => {
  const key = await keyFor('again@example.com');
  await answers(await comes('again@example.com', key), 'Again');
  const nobody = openBrowser(server.address);
  const look = async (invitation: string, browser = nobody) => (await browser.ask('/api/set-up/invitation', 'POST', { invitation })).is;
  assert.deepEqual(await look(key), { state: 'used' });
  assert.deepEqual(await look('x'.repeat(43)), { state: 'none' });
  const over = await keyFor('over@example.com');
  await openInvitations(trying.shapeAddress).takeBack((await import('../src/who.ts')).markOf(over));
  assert.deepEqual(await look(over), { state: 'none' });
  for (const wrong of [{}, { invitation: 'x' }, { invitation: key, more: 1 }]) assert.equal((await nobody.ask('/api/set-up/invitation', 'POST', wrong)).status, 400);
  const again = openBrowser(server.address);
  await signIn(again, trying, 'again@example.com');
  assert.equal(((await again.ask('/api/sign-in')).is.company as KeptCompany).name, 'Again');
});

test('somebody with a company and no invitation who sends an answer by hand hears that there is nothing to answer, and nothing is made', async () => {
  const dita = as('dita');
  const before = await trying.directly('select count(*) from company where id in (select company from entry where name = \'Dita Example\')');
  for (const sent of [{ name: 'By hand' }, { country: 'SG' }, { size: '1-10' }]) assert.deepEqual((await dita.ask('/api/set-up', 'PUT', sent)).is, { state: 'nothing' });
  assert.deepEqual(await trying.directly('select count(*) from company where id in (select company from entry where name = \'Dita Example\')'), before);
});

describe('the first person', () => {
  test('sees and changes the settings and the list, and nobody else of the company does', async () => {
    const [amina, bo] = [as('amina'), as('bo')];
    const shown = (await amina.ask('/api/company/settings')).is as { settings: Record<string, string>; people: { name: string }[]; first: string };
    assert.deepEqual([shown.settings.name, shown.people.map(({ name }) => name), shown.first], [a.name, ['Amina Example', 'Bo Example', 'Eli Example'], amina.person]);
    for (const [door, method, body] of [['/api/company/settings', 'GET'], ['/api/company/settings', 'PUT', { setting: 'size', value: '1-10' }], ['/api/next', 'PUT', { thing: 'teams', away: true }], ['/api/company/first-person', 'PUT', { person: bo.person }], ['/api/company/your-name', 'PUT', { name: 'Boss' }], ['/api/log', 'GET']] as const) assert.equal((await bo.ask(door, method, body)).status, 404, `${method} ${door}`);
    assert.deepEqual((await amina.ask('/api/company/settings', 'PUT', { setting: 'country', value: 'US', zone: 'America/Chicago' })).is, { state: 'changed' });
    const now = ((await amina.ask('/api/company/settings')).is as typeof shown).settings;
    // These alone: a later step brings more settings.
    const wanted = { name: a.name, size: '11-50', ...followsFrom('US', 'America/Chicago') };
    assert.deepEqual(Object.fromEntries(Object.keys(wanted).map((one) => [one, now[one]])), wanted);
    for (const wrong of [{ setting: 'country', value: 'US' }, { setting: 'currency', value: 'XXX' }, { setting: 'first', value: 'x' }, { setting: 'name', value: '' }]) assert.equal((await amina.ask('/api/company/settings', 'PUT', wrong)).status, 400, JSON.stringify(wrong));
    assert.deepEqual((await bo.ask('/api/next')).is, { state: 'not-yours' });
    assert.deepEqual((await amina.ask('/api/company/your-name', 'PUT', { name: 'Amina  Otherwise' })).is, { state: 'changed' });
    assert.equal((await amina.ask('/api/sign-in')).is.name, 'Amina Otherwise');
    await amina.ask('/api/next', 'PUT', { thing: 'teams', away: true });
    assert.deepEqual(((await amina.ask('/api/next')).is.things as { thing: string; gone?: string }[]).find(({ thing }) => thing === 'teams'), { thing: 'teams', gone: 'put-away' });
  });

  test('hands over to somebody of their company and to nobody else, and then the doors are theirs no more. A shorter log is told to the new one', async () => {
    const [chen, dita, bo] = [as('chen'), as('dita'), as('bo')];
    for (const person of [bo.person, chen.person, '20000000-0000-4000-8000-0000000000ef']) assert.equal((await chen.ask('/api/company/first-person', 'PUT', { person })).status, 404, String(person));
    assert.equal((await chen.ask('/api/company/first-person', 'PUT', { person: null })).status, 400);
    assert.deepEqual((await chen.ask('/api/company/first-person', 'PUT', { person: dita.person })).is, { state: 'changed' });
    assert.deepEqual([(await chen.ask('/api/log')).status, (await chen.ask('/api/company/settings')).status], [404, 404]);
    assert.deepEqual([(await chen.ask('/api/next')).is, (await dita.ask('/api/next')).is.state], [{ state: 'not-yours' }, 'next']);
    assert.equal((await dita.ask('/api/log/keep', 'PUT', { months: 6 })).status, 200);
    const [mail] = await trying.directly<{ address: string }>(`select address from email where company = '${b.id}' and kind = 'log-keep-shorter'`);
    assert.equal(mail?.address, 'dita@example.com');
  });
});

test('the records go away behind the guard, before a door knows who asks: it says so, and never that the program broke', async () => {
  const app = openApp({ addPlace: () => undefined, note: () => undefined, report: () => '482913' } as never);
  const gone = async () => { const records = openRecords('postgres://nobody:x@127.0.0.1:1/x', { onLost: () => undefined }); try { return await records.of(a.id).readFirst() as never; } finally { await records.close(); } };
  addSettingsDoors(app, { ownOfFirst: gone, personOf: async () => undefined, faults: { report: () => '482913' } });
  try {
    for (const [method, url] of [['GET', '/api/next'], ['PUT', '/api/next'], ['GET', '/api/company/settings'], ['PUT', '/api/company/settings'], ['PUT', '/api/company/first-person'], ['PUT', '/api/company/your-name']] as const) {
      const answer = await app.inject({ method, url, ...(method === 'PUT' && { payload: {} }) });
      assert.deepEqual([answer.statusCode, answer.json(), answer.headers['fault-number']], [503, { state: 'away' }, '482913'], `${method} ${url}`);
    }
  } finally { await app.close(); }
});

describe('many from one place', () => {
  test('a place is what the last door of ours has seen, and whatever stands before it is not looked at', () => {
    const place = (remoteAddress: string, forwarded: string | undefined, doors: number) => placeOf({ headers: { 'x-forwarded-for': forwarded }, socket: { remoteAddress } }, doors);
    assert.equal(place('203.0.113.7', '198.51.100.1', 0), '203.0.113.7', 'with no door before us the heading is somebody’s own word');
    assert.equal(place('10.0.0.1', '1.1.1.1, 2.2.2.2, 198.51.100.1', 1), '198.51.100.1');
    assert.equal(place('10.0.0.1', '1.1.1.1, 198.51.100.1, 10.0.0.9', 2), '198.51.100.1');
    for (const strange of [undefined, '', 'x', '1.1.1.1, not an address']) assert.equal(place('::ffff:10.0.0.1', strange, 1), '10.0.0.1');
    // One line has very many of the newer addresses, and is one place all the same.
    assert.equal(place('2001:db8:1:2:3:4:5:6', undefined, 0), place('2001:0db8:1:2::9', undefined, 0));
    assert.notEqual(place('2001:db8:1:2::1', undefined, 0), place('2001:db8:1:3::1', undefined, 0));
  });

  test('through how many doors the last fifty questions came is counted, the most usual first', () => {
    const doors = countDoors();
    assert.deepEqual(doors.seen(), []);
    for (const forwarded of [undefined, ...Array<string>(20).fill('1.1.1.1, 2.2.2.2, 3.3.3.3'), ...Array<string>(30).fill('1.1.1.1, 2.2.2.2')]) doors.came({ headers: { 'x-forwarded-for': forwarded } });
    assert.deepEqual(doors.seen(), [{ doors: 2, questions: 30 }, { doors: 3, questions: 20 }]);
  });

  test('so many are taken at once, then one after each pause, and nobody else is held up', () => {
    let now = 0;
    const waits = slowDown({ atOnce: 3, every: 1000 }, () => now);
    assert.deepEqual([waits('a'), waits('a'), waits('a'), waits('a'), waits('b')], [0, 0, 0, 1000, 0]);
    // Whoever goes on trying does not wait longer for it.
    for (let i = 0; i < 50; i += 1) waits('a');
    now = 1000;
    assert.deepEqual([waits('a'), waits('a')], [0, 1000]);
    now = 60_000;
    assert.deepEqual([waits('a'), waits('a'), waits('a'), waits('a')], [0, 0, 0, 1000]);
  });

  test('at the doors: a made-up forwarding address does not get round it, another place is not held up, and signing in without an invitation goes on', async () => {
    const from = (address: string, made = '') => ({ 'x-forwarded-for': `${made}${address}` });
    const look = async (headers: Record<string, string>) => (await openBrowser(copy.address).ask('/api/set-up/invitation', 'POST', { invitation: 'y'.repeat(43) }, headers)).is;
    const states = [];
    for (let i = 0; i < 25; i += 1) states.push((await look(from('198.51.100.1', `10.1.1.${i}, `))).state);
    assert.deepEqual(states, [...Array<string>(20).fill('none'), ...Array<string>(5).fill('waits')]);
    const slowed = await look(from('198.51.100.1'));
    assert.ok(slowed.state === 'waits' && Number(slowed.seconds) >= 1 && Number(slowed.seconds) <= 10);
    assert.equal((await look(from('198.51.100.2'))).state, 'none');
    const code = (body: object) => openBrowser(copy.address).ask('/api/sign-in/code', 'POST', body, from('198.51.100.1'));
    assert.equal((await code({ address: 'z@example.com', invitation: 'y'.repeat(43) })).is.state, 'waits');
    assert.equal((await code({ address: 'z@example.com' })).is.state, 'sent');
  });
});

describe('who makes an invitation', () => {
  test('the real app has no door for it, also not for somebody who knows its name. The trial version has one, behind its lock', async () => {
    assert.deepEqual(server.doors.filter((door) => /invit/.test(door)), ['POST /api/set-up/invitation']);
    assert.ok(!server.doors.includes('POST /api/trial/invitation'));
    const amina = as('amina');
    for (const browser of [amina, openBrowser(server.address)]) assert.equal((await browser.ask('/api/trial/invitation', 'POST', { address: 'x@example.com' })).status, 404);

    const fresh = await startTryingRecords();
    const basic = { authorization: `Basic ${Buffer.from('amina:the-long-password').toString('base64')}` };
    const trial = await startServer(readSettings({ DATABASE_URL: fresh.appAddress, SHAPE_DATABASE_URL: fresh.shapeAddress, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: started.folder, TRIAL: 'on', TRIAL_PEOPLE: 'amina: the-long-password' }), { log: false });
    try {
      for (const [door, why] of Object.entries(OPEN_IN_TRIAL)) assert.ok(trial.doors.includes(door) && !server.doors.includes(door) && why.length > 10, door);
      assert.equal((await openBrowser(trial.address).ask('/api/trial/invitation', 'POST', { address: 'x@example.com' })).status, 401);
      const browser = openBrowser(trial.address, basic);
      assert.equal((await browser.ask('/api/trial/invitation', 'POST', { address: 'nobody here' })).status, 400);
      assert.deepEqual((await browser.ask('/api/trial/invitation', 'POST', { address: 'X@Example.com' })).is, { state: 'invited' });
      const mail = await newest(fresh, 'x@example.com');
      const link = /http\S+#\S+/.exec(mail?.text ?? '')?.[0] ?? '';
      assert.ok(link.startsWith(`${trial.address}/set-up#`));
      assert.deepEqual((await browser.ask('/api/set-up/invitation', 'POST', { invitation: invitationKeyOf(link) })).is, { state: 'holds', address: 'x@example.com' });
    } finally { await trial.close(); await fresh.stop(); }
  });

  test('the file for Render says how many doors stand before the app, the setting is read, and the limit holds with it. The page for us says through how many the questions came, and no address', async () => {
    const given = (await readRender()).services[0]?.envVars.find(({ key }) => key === 'FRONT_DOORS')?.value ?? '';
    assert.match(given, /^[1-5]$/, 'apps/server/render.yaml gives it');
    const fresh = await startTryingRecords();
    const basic = { authorization: `Basic ${Buffer.from('amina:the-long-password').toString('base64')}` };
    const trial = await startServer(readSettings({ DATABASE_URL: fresh.appAddress, SHAPE_DATABASE_URL: fresh.shapeAddress, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: started.folder, TRIAL: 'on', TRIAL_PEOPLE: 'amina: the-long-password', FRONT_DOORS: given }), { log: false });
    try {
      // What somebody made up, where they really come from, and the doors of the hosting service behind it.
      const from = (place: string, made: string) => ({ ...basic, 'x-forwarded-for': [made, place, ...Array<string>(Number(given) - 1).fill('10.0.0.9')].join(', ') });
      const look = async (place: string, made: string) => (await openBrowser(trial.address).ask('/api/set-up/invitation', 'POST', { invitation: 'y'.repeat(43) }, from(place, made))).is.state;
      const states = [];
      for (let i = 0; i < 21; i += 1) states.push(await look('198.51.100.1', `192.0.2.${i}`));
      assert.deepEqual([states.at(0), states.at(-1)], ['none', 'waits'], 'another made-up address each time does not get round it');
      assert.equal(await look('198.51.100.2', '192.0.2.1'), 'none');

      const amina = openBrowser(trial.address, { ...basic, 'x-forwarded-for': Array<string>(Number(given)).fill('198.51.100.7').join(', ') });
      for (let i = 0; i < 50; i += 1) await amina.ask('/api/greeting');
      await amina.ask('/api/health');
      await signIn(amina, fresh, 'amina@example.com');
      const { is } = await amina.ask('/api/watch');
      assert.deepEqual(is.doors, { set: Number(given), seen: [{ doors: Number(given), questions: 50 }] });
      assert.ok(!JSON.stringify(is).includes('198.51.100'));
      // The real app says nothing of it.
      assert.equal((await as('amina').ask('/api/watch')).is.doors, undefined);
    } finally { await trial.close(); await fresh.stop(); }
  });

  test('the program makes one and takes it back, and says plainly what it needs', async () => {
    const file = fileURLToPath(new URL('../src/invite.ts', import.meta.url));
    const call = (args: string[], owner = trying.shapeAddress) => run(process.execPath, [file, ...args], { env: { ...process.env, SHAPE_DATABASE_URL: owner } }).then(({ stdout }) => stdout, (fault: { stderr: string }) => `FAILED ${fault.stderr}`);
    const said = await call(['By.Hand@example.com', 'https://app.example.com']);
    const link = /https:\S+#\S+/.exec(said)?.[0] ?? '';
    assert.match(said, /by\.hand@example\.com is invited, until \d{4}-\d\d-\d\d/);
    const look = async () => (await openBrowser(server.address).ask('/api/set-up/invitation', 'POST', { invitation: invitationKeyOf(link) })).is.state;
    assert.equal(await look(), 'holds');
    assert.match(await call(['back', link]), /taken back/);
    assert.equal(await look(), 'none');
    assert.match(await call(['back', link]), /nothing to take back/);
    assert.match(await call(['x@example.com', 'http://app.example.com']), /FAILED Name an address/, 'a link goes over a safe connection alone');
    assert.match(await call(['x@example.com', 'https://app.example.com'], ''), /FAILED The setting SHAPE_DATABASE_URL is missing/);
    // With the role of the app it is refused, and no value stands in what is said.
    const refused = await call(['secret.name@example.com', 'https://app.example.com'], trying.appAddress);
    assert.match(refused, /FAILED The records did not do it \(42501\)/);
    assert.ok(!refused.includes('secret.name'));
  });
});

test('the made-up companies have what the rules make of their countries', () => {
  for (const { name, follows } of madeUp) assert.deepEqual(follows, followsFrom(follows.country), name);
});

test('no program of ours lets somebody in, or ends that, without a line in the log', async () => {
  const src = new URL('../src/', import.meta.url);
  for (const file of await fs.readdir(src)) assert.doesNotMatch(await fs.readFile(new URL(file, src), 'utf8'), /\.(letIn|endEntry)\(/, file);
});
});
