import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { KeptCompany, TryingRecords } from '@madav-hr-management-v1/records';
import { ways } from '../src/sending.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { atSteps, places } from '../src/sign-in-doors.ts';
import { cookiesAt, markOf, markOfCode, newCode, newKey } from '../src/who.ts';
import { later, newest, openBrowser, signIn, startCopies, type Said } from './browser.ts';
import { run } from './program.ts';

let started: Awaited<ReturnType<typeof startCopies>>;
let trying: TryingRecords;
let one: RunningServer;
let two: RunningServer;
let a: KeptCompany;
let b: KeptCompany;
before(async () => {
  started = await startCopies([{}, {}]);
  ({ trying, a, b } = started);
  [one, two] = started.servers as [RunningServer, RunningServer];
});
after(() => started?.stop());

const AMINA = 'amina@example.com';
/** Who is signed in there. What tells one account from another has a check of its own. */
const who = async (browser: ReturnType<typeof openBrowser>, at = one) => { const { who: _, ...is } = (await browser.ask('/api/sign-in', 'GET', undefined, {}, at.address)).is; return is; };

test('the address, the code out of the email, and the app opens as that person. The same code opens nothing a second time', async () => {
  const browser = openBrowser(one.address);
  assert.deepEqual(await who(browser), { state: 'nobody', trialEmails: true });
  assert.deepEqual((await browser.ask('/api/sign-in/code', 'POST', { address: ' Amina@Example.com ' })).is, { state: 'sent', again: 60 });
  assert.deepEqual(await who(browser), { state: 'nobody', asked: true, trialEmails: true });
  const email = await newest(trying, AMINA);
  assert.equal(email?.kind, 'sign-in-code');
  assert.match(email?.code ?? '', /^\d{6}$/);
  assert.ok(!email?.subject.includes(email.code));
  const asked = browser.copy();
  const first = await browser.ask('/api/sign-in', 'POST', { code: `${email?.code.slice(0, 3)} ${email?.code.slice(3)}`, own: false });
  assert.deepEqual([first.status, first.is], [200, { state: 'signed-in' }]);
  const company = { id: a.id, name: a.name };
  assert.deepEqual(await who(browser), { state: 'signed-in', name: 'Amina Example', company, companies: [company] });
  assert.deepEqual((await browser.ask(`/api/companies/${a.id}`)).is, { state: 'company', name: a.name });
  assert.equal((await browser.ask(`/api/companies/${b.id}`)).status, 404);
  for (const again of [asked, browser.copy()]) assert.deepEqual((await again.ask('/api/sign-in', 'POST', { code: email?.code, own: false })).is, { state: 'over' });
});

test('no program of a page can read the keys, they go to us alone, and over a safe connection where there is one', async () => {
  const plain = openBrowser(one.address);
  await signIn(plain, trying, 'bo@example.com');
  assert.deepEqual([...plain.cookies.keys()].sort(), ['madav-browser', 'madav-session']);
  for (const given of plain.given) assert.match(given, /^madav-(session|browser)=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax$/);
  assert.match(plain.given.find((given) => given.startsWith('madav-session')) ?? '', /Max-Age=43200;/);

  const safe = openBrowser(one.address, { 'x-forwarded-proto': 'https' });
  await signIn(safe, trying, 'chen@example.com', true);
  assert.deepEqual([...safe.cookies.keys()].sort(), ['__Host-madav-browser', '__Host-madav-session']);
  for (const given of safe.given) assert.match(given, /^__Host-madav-(session|browser)=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax; Secure$/);
  assert.match(safe.given.find((given) => given.startsWith('__Host-madav-session')) ?? '', /Max-Age=2592000;/);
  assert.equal((await who(safe)).state, 'signed-in');
  // A key that came without the safe connection is none there.
  for (const [name, value] of [...safe.cookies]) { safe.cookies.delete(name); safe.cookies.set(name.replace('__Host-', ''), value); }
  assert.equal((await who(safe)).state, 'nobody');
  // Where the app answers to others than this computer, there is no way without it.
  const request = { headers: {} } as Parameters<ReturnType<typeof cookiesAt>['give']>[0];
  for (const host of ['0.0.0.0', '10.0.0.7', '::', 'hr.example.com']) assert.match(cookiesAt(host).give(request, 'session', newKey(), 1000), /^__Host-.*; Secure$/, host);
  for (const host of ['127.0.0.1', 'localhost', '::1']) assert.doesNotMatch(cookiesAt(host).give(request, 'session', newKey(), 1000), /Secure/, host);
});

test('signing in gives the browser a new key for who is signed in and a new one for itself, and the old ones are worth nothing', async () => {
  await later(trying, 20);
  const browser = openBrowser(one.address);
  await signIn(browser, trying, 'dita@example.com');
  const before = browser.copy();
  await later(trying, 2);
  await browser.ask('/api/sign-in/code', 'POST', { address: 'dita@example.com' });
  assert.equal(browser.cookies.get('madav-browser'), before.cookies.get('madav-browser'), 'asking for a code keeps the key of the browser');
  assert.equal((await browser.ask('/api/sign-in', 'POST', { code: (await newest(trying, 'dita@example.com'))?.code, own: false })).is.state, 'signed-in');
  for (const name of ['madav-session', 'madav-browser']) {
    assert.match(browser.cookies.get(name) ?? '', /^[\w-]{43}$/);
    assert.notEqual(browser.cookies.get(name), before.cookies.get(name), name);
  }
  assert.equal((await who(before)).state, 'nobody', 'the key of before');
  assert.equal((await who(browser)).state, 'signed-in');
  const known = await trying.directly<{ mark: Buffer }>('select mark from known_browser');
  assert.ok(known.some(({ mark }) => mark.equals(markOf(browser.cookies.get('madav-browser') ?? ''))));
  assert.ok(!known.some(({ mark }) => mark.equals(markOf(before.cookies.get('madav-browser') ?? ''))));
});

test('the page can tell one account from another, in every browser alike, and learns no key of it', async () => {
  await later(trying, 20);
  const told = async (address: string, at: RunningServer) => { const browser = openBrowser(at.address); await signIn(browser, trying, address); return String((await browser.ask('/api/sign-in')).is.who); };
  const [first, second, other] = [await told('bo@example.com', one), await told('bo@example.com', two), await told('chen@example.com', one)];
  assert.match(first, /^[0-9a-f]{16}$/);
  assert.equal(first, second);
  assert.notEqual(first, other);
  const keys = (await trying.directly<{ id: string }>('select id from account')).map(({ id }) => id.replaceAll('-', ''));
  assert.ok(!keys.some((key) => key.includes(first) || key.includes(other)));
});

test('of the key and the code the records hold marks alone, and those alone do not give a code away', async () => {
  const browser = openBrowser(one.address);
  await browser.ask('/api/sign-in/code', 'POST', { address: 'dita@example.com' });
  const { code = '' } = await newest(trying, 'dita@example.com') ?? {};
  const [kept] = await trying.directly<{ browser: Buffer; code: Buffer }>('select browser, code from sign_in order by asked desc limit 1');
  const key = browser.cookies.get('madav-browser') ?? '';
  assert.deepEqual([kept?.browser, kept?.code], [markOf(key), markOfCode(key, code)]);
  // Every code there is, tried with all that stands in the records beside it: none fits.
  const known = [markOf(''), kept?.browser.toString('base64url'), kept?.browser.toString('hex'), ''].map(String);
  for (const guess of [code, ...Array.from({ length: 2000 }, newCode)]) for (const secret of known) assert.notDeepEqual(markOfCode(secret, guess), kept?.code);
  assert.equal((await browser.ask('/api/sign-in', 'POST', { code, own: false })).is.state, 'signed-in');
  const all = JSON.stringify(await trying.directly('select s::text from session s union all select k::text from known_browser k union all select t::text from sign_in t'));
  for (const secret of browser.cookies.values()) assert.ok(!all.includes(secret) && !all.includes(Buffer.from(secret).toString('hex')));
  // Codes are spread over all there are, and begin with a 0 as often as with any other digit.
  const first = Array.from({ length: 20_000 }, () => newCode());
  assert.ok(first.every((one) => /^\d{6}$/.test(one)));
  for (const digit of '0123456789') { const often = first.filter((one) => one.startsWith(digit)).length; assert.ok(often > 1700 && often < 2300, `${digit}: ${often}`); }
});

test('two copies of the app: the same code at the same moment opens once, and wrong ones count together', async () => {
  await later(trying, 20);
  const browser = openBrowser(one.address);
  await browser.ask('/api/sign-in/code', 'POST', { address: AMINA });
  const { code } = await newest(trying, AMINA) ?? {};
  const states = await Promise.all([one, two, one, two].map(async ({ address }) => (await browser.copy().ask('/api/sign-in', 'POST', { code, own: false }, {}, address)).is.state));
  assert.deepEqual(states.sort(), ['over', 'over', 'over', 'signed-in']);

  await later(trying, 20);
  const other = openBrowser(one.address);
  await other.ask('/api/sign-in/code', 'POST', { address: AMINA });
  const right = (await newest(trying, AMINA))?.code ?? '';
  const wrong = String((Number(right) + 1) % 1_000_000).padStart(6, '0');
  const tries = await Promise.all([one, two, one, two, one].map(async ({ address }) => (await other.copy().ask('/api/sign-in', 'POST', { code: wrong, own: false }, {}, address)).is));
  assert.deepEqual(tries.map(({ state }) => state).sort(), ['waits', 'wrong', 'wrong', 'wrong', 'wrong']);
  assert.deepEqual(tries.find(({ state }) => state === 'waits'), { state: 'waits', minutes: 15 });
  assert.deepEqual((await openBrowser(two.address).ask('/api/sign-in/code', 'POST', { address: AMINA })).is, { state: 'waits', minutes: 15 });
  const told = await newest(trying, AMINA);
  assert.equal(told?.kind, 'sign-in-waits');
  assert.match(told?.text ?? '', /five wrong codes/);
  await later(trying, 20);
});

test('signed out here, it is over in the other copy at the very next question. Signed out everywhere on the phone, the computer is out too', async () => {
  const [phone, computer] = [openBrowser(one.address), openBrowser(two.address)];
  await signIn(phone, trying, 'bo@example.com');
  await signIn(computer, trying, 'bo@example.com', true);
  const before = phone.copy();
  assert.deepEqual((await phone.ask('/api/sign-out', 'POST', { everywhere: false })).is, { state: 'done' });
  assert.deepEqual([...phone.cookies.keys()], ['madav-browser']);
  assert.equal((await who(before, two)).state, 'nobody');
  assert.equal((await before.ask(`/api/companies/${a.id}`, 'GET', undefined, {}, two.address)).status, 404);
  assert.equal((await who(computer, two)).state, 'signed-in');

  await later(trying, 20);
  await signIn(phone, trying, 'bo@example.com');
  assert.deepEqual((await phone.ask('/api/sign-out', 'POST', { everywhere: true })).is, { state: 'done' });
  assert.equal((await who(computer, two)).state, 'nobody');
  assert.equal((await computer.ask(`/api/companies/${a.id}`, 'GET', undefined, {}, two.address)).status, 404);
});

test('somebody with two companies is in none until they choose, sees that one alone, and can go over to the other', async () => {
  const eli = openBrowser(one.address);
  assert.equal((await signIn(eli, trying, 'eli@example.com')).is.state, 'signed-in');
  const companies = [a, b].map(({ id, name }) => ({ id, name }));
  assert.deepEqual(await who(eli), { state: 'signed-in', companies });
  for (const { id } of [a, b]) assert.equal((await eli.ask(`/api/companies/${id}`)).status, 404);
  for (const [own, other] of [[a, b], [b, a]] as const) {
    assert.deepEqual((await eli.ask('/api/sign-in/company', 'PUT', { company: own.id })).is, { state: 'done' });
    assert.deepEqual(await who(eli), { state: 'signed-in', name: 'Eli Example', company: { id: own.id, name: own.name }, companies });
    assert.equal((await eli.ask(`/api/companies/${own.id}`)).status, 200);
    assert.equal((await eli.ask(`/api/companies/${other.id}`)).status, 404);
  }
});

test('somebody who has left is out at the next question, and gets no code. The answer does not say so', async () => {
  const dita = openBrowser(one.address);
  await later(trying, 20);
  await signIn(dita, trying, 'dita@example.com');
  assert.equal((await who(dita)).state, 'signed-in');
  await trying.directly("update entry set ended = now() where name = 'Dita Example'");
  assert.equal((await who(dita)).state, 'nobody');
  assert.equal((await dita.ask(`/api/companies/${b.id}`)).status, 404);
  await trying.directly("update email_to_account set address = 'before@example.com' where address = 'dita@example.com'");
  await later(trying, 20);
  assert.deepEqual((await openBrowser(one.address).ask('/api/sign-in/code', 'POST', { address: 'dita@example.com' })).is, { state: 'sent', again: 60 });
  assert.equal(await newest(trying, 'dita@example.com'), undefined);
  await trying.directly("update entry set ended = null where name = 'Dita Example'");
});

test('an address nobody knows gets the same words in the same form after the same time, when a code is asked for and when one is tried', { timeout: 120_000 }, async (t) => {
  const [known, strange] = [['amina', 'bo', 'chen', 'dita', 'eli'], ['somebody', 'anybody', 'who', 'where', 'whatever']].map((names) => names.map((name) => `${name}@example.com`)) as [string[], string[]];
  const form = ({ status, is, headers }: Said) => JSON.stringify([status, is, [...headers].filter(([name]) => name !== 'date').map(([name, value]) => [name, value.replace(/=[\w-]{43};/, '=…;')])]);
  const middle = (times: number[]) => times.toSorted((x, y) => x - y)[Math.floor(times.length / 2)] ?? 0;
  const took = { known: [[], []] as number[][], strange: [[], []] as number[][] };
  for (let turn = 0; turn < 3; turn += 1) {
    await later(trying, 24 * 60 + 1);
    for (let i = 0; i < known.length; i += 1) {
      // One after the other, and each of the two kinds first as often as the other.
      const pair = [['known', known[i]], ['strange', strange[i]]] as ['known' | 'strange', string][];
      const forms: string[][] = [];
      for (const [kind, address] of (i + turn) % 2 ? pair : pair.reverse()) {
        const browser = openBrowser(one.address);
        const asked = await browser.ask('/api/sign-in/code', 'POST', { address });
        const right = (await newest(trying, address))?.code;
        const tried = await browser.ask('/api/sign-in', 'POST', { code: right === '000000' ? '000001' : '000000', own: false });
        took[kind][0]?.push(asked.took);
        took[kind][1]?.push(tried.took);
        forms.push([form(asked), form(tried)]);
      }
      assert.deepEqual(forms[0], forms[1]);
    }
  }
  for (const [i, what] of ['asking for a code', 'trying a wrong one'].entries()) {
    const [x, y] = [took.known[i] ?? [], took.strange[i] ?? []];
    t.diagnostic(`${what}: known ${middle(x).toFixed(1)} ms (${Math.min(...x).toFixed(1)} to ${Math.max(...x).toFixed(1)}), not known ${middle(y).toFixed(1)} ms (${Math.min(...y).toFixed(1)} to ${Math.max(...y).toFixed(1)}), of ${x.length} each`);
    assert.ok(Math.min(...x, ...y) >= 300, 'never before its step');
    assert.ok(Math.abs(middle(x) - middle(y)) < 10, `${what}: ${middle(x)} and ${middle(y)}`);
  }
});

test('the work behind an answer does not show in its time: it comes at a full step', async () => {
  for (const [works, step] of [[0, 1], [30, 1], [90, 1], [130, 2]] as const) {
    const began = performance.now();
    assert.equal(await atSteps(async () => { await wait(works); return 'done'; }, 100), 'done');
    const took = performance.now() - began;
    assert.ok(took >= step * 100 && took < step * 100 + 40, `${works}: ${took}`);
  }
  // Many, each of which takes another part of a thousandth longer.
  const took = await Promise.all(Array.from({ length: 200 }, async (_, i) => { const began = performance.now(); await atSteps(async () => { const until = began + 1 + i / 100; while (performance.now() < until) await undefined; }, 50); return performance.now() - began; }));
  assert.ok(Math.min(...took) >= 50, `${Math.min(...took)}`);
});

test('however many come at the door of the sign-in, few at once ask the records, the others wait in their order, and no place is lost', async () => {
  const inTurn = places(2, 3);
  let now = 0;
  let most = 0;
  const order: number[] = [];
  const work = (i: number) => inTurn(async () => { now += 1; most = Math.max(most, now); await wait(5); now -= 1; order.push(i); if (i === 1) throw new Error('broken'); });
  const all = await Promise.allSettled(Array.from({ length: 7 }, (_, i) => work(i)));
  assert.deepEqual(all.map(({ status }) => status), ['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled', 'rejected', 'rejected']);
  assert.deepEqual([most, order], [2, [0, 1, 2, 3, 4]]);
  await Promise.all([7, 8, 9].map(work));
  assert.equal(now, 0);
});

test('what is no address and no code is refused, and nothing of it comes back', async () => {
  const browser = openBrowser(one.address);
  for (const body of [{}, { address: 'amina' }, { address: 5 }, { address: 'a@b.c, d@e.f' }, { address: AMINA, more: 1 }, { address: `${'x'.repeat(300)}@example.com` }, []]) assert.deepEqual(await browser.ask('/api/sign-in/code', 'POST', body).then(({ status, is }) => [status, is]), [400, { statusCode: 400, error: 'Bad Request' }]);
  for (const body of [{}, { code: '12345', own: true }, { code: '123456' }, { code: 123456, own: true }, { code: '12345a', own: false }, { code: '123456', own: 'yes' }]) assert.equal((await browser.ask('/api/sign-in', 'POST', body)).status, 400);
  assert.deepEqual((await browser.ask('/api/sign-in', 'POST', { code: '123456', own: false })).is, { state: 'over' });
});

describe('as the app runs for real', () => {
  test('neither the code, nor a key, nor the address stands in the log or in the notes about faults, also when the records break in the middle', { timeout: 60_000 }, async () => {
    const program = run('main.ts', [], { DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: started.folder, EMAIL_WAY: 'trial' });
    try {
      const [, address = ''] = await program.until(/listening at (http:[^"\s]+)/);
      await program.until(/have the shape this version needs/);
      await later(trying, 24 * 60 + 1);
      await trying.directly('truncate fault');
      const browser = openBrowser(address);
      const secrets = ['chen@example.com', 'chen', 'never.was@example.com', 'never.was'];
      await signIn(browser, trying, 'chen@example.com');
      secrets.push(...browser.cookies.values(), (await newest(trying, 'chen@example.com'))?.code ?? '');
      await openBrowser(address).ask('/api/sign-in/code', 'POST', { address: 'never.was@example.com' });
      // PostgreSQL itself puts what was asked into its faults now.
      await trying.directly('alter table sign_in rename to sign_in_kept; create view sign_in as select (k.browser::text || a.address)::integer as browser, k.address, k.account, k.code, k.asked from sign_in_kept k, account a; grant select on sign_in to madav_app; alter table session rename to session_kept');
      const other = openBrowser(address);
      for (const [name, value] of browser.cookies) other.cookies.set(name, value);
      assert.equal((await other.ask('/api/sign-in/code', 'POST', { address: 'chen@example.com' })).status, 503);
      const failed = await other.ask('/api/sign-in', 'POST', { code: '271828', own: true });
      assert.deepEqual([failed.status, failed.is], [503, { state: 'away' }]);
      assert.match(failed.headers.get('fault-number') ?? '', /^\d{6}$/);
      assert.deepEqual([(await other.ask('/api/sign-in')).is, (await other.ask('/api/log')).status, (await other.ask('/api/sign-out', 'POST', { everywhere: true })).status], [{ state: 'away' }, 503, 503]);
      await trying.directly('drop view sign_in; alter table sign_in_kept rename to sign_in; alter table session_kept rename to session');
      await trying.away();
      await other.ask('/api/sign-in/code', 'POST', { address: 'chen@example.com' });
      await trying.back();
      assert.equal(await program.stop(), 0);
      const notes = JSON.stringify(await trying.directly('select * from fault'));
      assert.match(notes, /\/api\/sign-in\/code/);
      for (const secret of [...secrets, '271828']) for (const text of [notes, program.said()]) assert.ok(secret && !text.includes(secret), secret);
    } finally { if (program.child.exitCode === null) program.child.kill('SIGKILL'); await trying.back(); }
  });

  test('trial emails show everybody every code, so the app does not start with them where others than this computer reach it. The trial version does, behind its lock', async () => {
    const settings = { databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, port: 0, pageFolder: started.folder, emailWay: 'trial' } as const;
    // One that starts all the same is ended at once. Otherwise it would run on behind this test, and nobody would hear that it is red.
    const starts = async (...how: Parameters<typeof startServer>) => { const server = await startServer(...how); await server.close(); };
    for (const host of ['0.0.0.0', '::', '10.0.0.7', 'hr.example.com']) await assert.rejects(starts({ ...settings, host }, { log: false }), /EMAIL_WAY is "trial", and the app answers to others than this computer/, host);
    await assert.rejects(starts({ databaseUrl: trying.appAddress, port: 0, pageFolder: started.folder, host: '0.0.0.0' }, { log: false, way: ways.trial }), /answers to others than this computer/, 'however it was handed in');
    const program = run('main.ts', [], { DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '0.0.0.0', PORT: '0', PAGE_FOLDER: started.folder, EMAIL_WAY: 'trial' });
    const limit = setTimeout(() => program.child.kill('SIGKILL'), 10_000);
    assert.equal(await program.ended, 1, 'it ends by itself');
    clearTimeout(limit);
    assert.match(program.said(), /did not start[^]*EMAIL_WAY is "trial"/);
    assert.doesNotMatch(program.said(), /listening/);
    // Without that way the app starts there as always.
    await (await startServer({ databaseUrl: trying.appAddress, port: 0, pageFolder: started.folder, host: '0.0.0.0' }, { log: false })).close();
  });

  test('without the setting for trial emails no door gives the code out, and the page does not speak of them', async () => {
    const real = await startCopies([{ emailWay: undefined }]);
    try {
      const browser = openBrowser(real.servers[0]?.address ?? '');
      assert.deepEqual((await browser.ask('/api/sign-in/code', 'POST', { address: AMINA })).is, { state: 'sent', again: 60 });
      assert.deepEqual((await browser.ask('/api/sign-in')).is, { state: 'nobody', asked: true });
      assert.equal((await browser.ask('/api/emails')).status, 404);
    } finally { await real.stop(); }
  });
});
