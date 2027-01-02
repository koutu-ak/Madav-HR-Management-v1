// Setting up a company: an invitation, its answers, and a company that is made whole or not at all. Everything is asked with the role of the app, in two copies of it.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import type { LogPerson } from '@madav-hr-management-v1/shared';
import { Client, Pool } from 'pg';
import { askWithin } from '../src/companies.ts';
import { openInvitations, openRecords, startTryingRecords, type KeptCompany, type Records, type TryingRecords } from '../src/index.ts';
import { HOLDS } from '../src/holds.ts';
import { actingIn } from '../src/log.ts';
import { nextDone } from '../src/settings.ts';
import { signInRecords } from '../src/sign-in.ts';
import { askTogether, type Together } from '../src/together.ts';

const mark = (key: string) => createHash('sha256').update(key).digest();
const hex = (key: string) => `'\\x${mark(key).toString('hex')}'`;
const email = (kind: string, to: string) => ({ kind, to, content: { subject: 'x', text: 'x', html: 'x' } });
const FOLLOWS = { currency: 'NZD', dates: 'dd/MM/yyyy', numbers: '1,234,567.89', zone: 'Pacific/Auckland', person: 'fay' };
const ANSWERS = { name: 'Blue Kettle', country: 'NZ', zone: 'Pacific/Auckland', size: '11-50' };

let trying: TryingRecords;
let one: Records;
let two: Records;
let a: KeptCompany;
let b: KeptCompany;
before(async () => {
  trying = await startTryingRecords();
  const open = () => openRecords(trying.appAddress, { shapeAddress: trying.shapeAddress, onLost: () => undefined });
  [one, two] = [open(), open()];
  await one.shape();
  [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
  await trying.people();
});
after(async () => { await one?.close(); await two?.close(); await trying?.stop(); });

const invite = async (address: string): Promise<string> => { const key = randomBytes(32).toString('base64url'); await openInvitations(trying.shapeAddress).invite(mark(key), address, () => email('company-invited', address)); return key; };
/** Presses the link, asks for a code with it, and is signed in. Gives back the mark of the sign-in. */
async function signsIn(address: string, invitation?: string, records = one): Promise<Buffer> {
  const [browser, session, code] = [randomBytes(32), randomBytes(32), randomBytes(32)];
  await records.signIn.ask({ address, browser, code, email: email('sign-in-code', address), ...(invitation !== undefined && { invitation: mark(invitation) }) });
  const second = { code: randomBytes(32), email: (to: string) => email('sign-in-code', to) };
  const tried = await records.signIn.try({ browser, code, session, newBrowser: randomBytes(32), stays: 60_000, second, waits: (to) => email('sign-in-waits', to) });
  assert.equal(tried.state, 'signed-in', address);
  return session;
}
const counted = async () => (await trying.directly<{ is: string }>("select concat_ws(' ', (select count(*) from company), (select count(*) from entry), (select count(*) from legal_company), (select count(*) from company_setting), (select count(*) from log), (select count(*) from account_company)) as is"))[0]?.is;
/** These settings are so. A later step brings more of them, which are not looked at here. */
const these = (is: object | undefined, wanted: Record<string, string>) => assert.deepEqual(Object.fromEntries(Object.entries(is ?? {}).filter(([name]) => Object.hasOwn(wanted, name))), wanted);
const newest = async (address: string) => (await trying.directly<{ company: string; used: Date | null; answers: string | null }>(`select company, used, concat(name, country, zone, size) as answers from company_invitation where address = '${address}' order by made desc limit 1`))[0];
/** Past the app, by hand, with its own role. */
async function byHand(work: (ask: (sql: string, values?: unknown[]) => Promise<Record<string, unknown>[]>) => Promise<void>): Promise<void> {
  const client = new Client({ connectionString: trying.appAddress });
  await client.connect();
  try { await client.query('begin'); await work(async (sql, values) => (await client.query(sql, values)).rows); } finally { await client.end(); }
}
const names = (ask: (sql: string, values?: unknown[]) => Promise<unknown>, what: Record<string, string>) => Promise.all(Object.entries(what).map(([name, value]) => ask('select set_config($1, $2, true)', [`madav.${name}`, value])));
const founded = async (address: string): Promise<{ id: string; who: LogPerson; session: Buffer }> => {
  const session = await signsIn(address, await invite(address));
  await one.setUp.answer(session, ANSWERS);
  assert.equal(await one.setUp.make(session, FOLLOWS), true);
  const id = (await one.signIn.read(session))?.company ?? '';
  return { id, session, who: { id: await one.of(id).readFirst() ?? '', name: 'fay' } };
};

describe('an invitation', () => {
  test('its mark alone stands there, it holds 14 days, and the role of the app neither lists nor makes one', async () => {
    const key = await invite('Fay@Example.com');
    const [line] = await trying.directly<{ line: string; address: string; days: number }>(`select t::text as line, address, (extract(epoch from until - made) / 86400)::float8 as days from company_invitation t where mark = ${hex(key)}`);
    assert.ok(line && !line.line.includes(key));
    assert.deepEqual([line.address, line.days], ['fay@example.com', 14]);
    await byHand(async (ask) => {
      assert.deepEqual(await ask('select * from company_invitation'), [], 'nothing is named, so nothing is there');
      await names(ask, { address: 'fay@example.com', company: a.id });
      assert.deepEqual(await ask('select * from company_invitation'), [], 'nor by the address or a company');
      await names(ask, { invitation: mark(key).toString('hex') });
      assert.equal((await ask('select address from company_invitation')).length, 1);
      await assert.rejects(ask("insert into company_invitation (mark, address) values (sha256('x'), 'x@example.com')"), /permission denied/);
    });
    // The address is in no list either.
    const from = await trying.directly<{ all: string }>('select string_agg(address, \' \') as all from email_from_us');
    assert.ok(!from[0]?.all.includes('fay@'));
  });

  test('it is for its own address alone, and whoever asks learns nothing of an account', async () => {
    const key = await invite('only@example.com');
    const answers = [];
    for (const address of ['stranger@example.com', 'only@example.com']) answers.push(await one.signIn.ask({ address, browser: randomBytes(32), code: randomBytes(32), email: email('sign-in-code', address), invitation: mark(key) }));
    assert.deepEqual(answers[0], answers[1]);
    assert.deepEqual(await trying.directly("select from account where address = 'stranger@example.com'"), []);
    // Without the key the address alone brings nothing, until it was taken up.
    await invite('later@example.com');
    await one.signIn.ask({ address: 'later@example.com', browser: randomBytes(32), code: randomBytes(32), email: email('sign-in-code', 'later@example.com') });
    assert.deepEqual(await trying.directly("select from account where address = 'later@example.com'"), []);
    assert.deepEqual(await one.setUp.look(mark(key)), { state: 'holds', address: 'only@example.com' });
    assert.equal(await one.setUp.look(mark('no such key')), undefined);
  });

  test('whoever is signed in with its address takes it up, and somebody else does not', async () => {
    const key = await invite('amina@example.com');
    const [amina, bo] = [await signsIn('amina@example.com'), await signsIn('bo@example.com')];
    assert.deepEqual(await one.setUp.look(mark(key), bo), { state: 'holds', address: 'amina@example.com' });
    assert.equal(await one.setUp.read(bo), undefined);
    assert.equal((await one.signIn.read(amina))?.setsUp, undefined);
    assert.deepEqual(await one.setUp.look(mark(key), amina), { state: 'yours' });
    assert.equal((await one.signIn.read(amina))?.setsUp, true);
    await openInvitations(trying.shapeAddress).takeBack(mark(key));
  });

  test('taken back, or run out, it opens nothing any more: neither its page, nor the questions, nor a company. Its answers go', async () => {
    for (const how of ['back', 'out'] as const) {
      const address = `gone-${how}@example.com`;
      const key = await invite(address);
      const session = await signsIn(address, key);
      await one.setUp.answer(session, ANSWERS);
      const before = await counted();
      if (how === 'back') {
        assert.equal(await openInvitations(trying.shapeAddress).takeBack(mark(key)), true);
        assert.equal(await openInvitations(trying.shapeAddress).takeBack(mark(key)), false, 'once');
        assert.equal((await newest(address))?.answers, '');
      } else await trying.directly(`alter table company_invitation disable trigger stays; update company_invitation set until = now() - interval '1 second' where mark = ${hex(key)}; alter table company_invitation enable trigger stays`);
      assert.equal(await one.setUp.look(mark(key)), undefined);
      assert.equal(await one.setUp.read(session), undefined);
      assert.equal(await one.setUp.answer(session, { name: 'Late' }), undefined);
      assert.equal(await one.setUp.make(session, FOLLOWS), false);
      assert.equal(await one.signIn.read(session), undefined, 'whoever has no company and nothing to set up is nobody');
      assert.equal(await counted(), before);
      if (how === 'out') { await one.signIn.clean(); assert.equal(await newest(address), undefined, 'one that has run out goes whole'); }
    }
  });
});

describe('the company', () => {
  test('the answers are kept one by one, on every device, and a new country forgets the time zone of the one before', async () => {
    const session = await signsIn('mid@example.com', await invite('mid@example.com'));
    await one.setUp.answer(session, { name: 'Half' });
    await one.setUp.answer(session, { country: 'US', zone: 'America/Chicago' });
    // Another device, another copy of the app, and no link.
    const other = await signsIn('mid@example.com', undefined, two);
    assert.deepEqual(await two.setUp.read(other), { address: 'mid@example.com', answers: { name: 'Half', country: 'US', zone: 'America/Chicago' } });
    assert.deepEqual((await two.setUp.answer(other, { country: 'NZ' }))?.answers, { name: 'Half', country: 'NZ' });
    assert.equal(await one.setUp.make(session, FOLLOWS), false, 'not before the last answer');
    await one.signIn.outEverywhere(session);
    assert.deepEqual([await one.signIn.read(session), await one.signIn.read(other)], [undefined, undefined], 'and they can sign out everywhere, without a company');
  });

  test('it is made whole: the company, its settings, the first person, their entry and its lines. The answers are gone, and whoever waits elsewhere is in it too', async () => {
    const session = await signsIn('whole@example.com', await invite('whole@example.com'));
    const elsewhere = await signsIn('whole@example.com', undefined, two);
    await one.setUp.answer(session, ANSWERS);
    const planned = (await newest('whole@example.com'))?.company ?? '';
    assert.equal(await one.of(planned).readCompany(planned), undefined, 'its key opens nothing before');
    assert.equal(await one.setUp.make(session, FOLLOWS), true);
    for (const who of [session, elsewhere]) assert.equal((await one.signIn.read(who))?.company, planned);
    const own = one.of(planned);
    assert.deepEqual(await own.readCompany(planned), { id: planned, name: 'Blue Kettle' });
    const settings = await own.readSettings();
    const { person: _person, ...follows } = FOLLOWS;
    these(settings?.settings, { name: 'Blue Kettle', country: 'NZ', size: '11-50', ...follows });
    assert.deepEqual(settings?.people, [{ id: settings?.first, name: 'fay' }]);
    assert.equal(await own.firstAddress(), 'whole@example.com');
    assert.deepEqual((await own.readLog({ most: 9 })).map(({ kind, who }) => [kind, who]), [['let-in', 'fay'], ['company-set-up', 'fay']]);
    assert.equal((await own.checkLog()).broken, undefined);
    const after = await newest('whole@example.com');
    assert.ok(after?.used && after.answers === '');
    // It sees nothing of any other, and no other anything of it.
    assert.equal(await own.readCompany(a.id), undefined);
    for (const other of [a, b]) assert.equal(await one.of(other.id).readCompany(planned), undefined);
  });

  test('twenty presses in two tabs, on two devices and in two copies of the app make one', async () => {
    const session = await signsIn('often@example.com', await invite('often@example.com'));
    const other = await signsIn('often@example.com', undefined, two);
    await one.setUp.answer(session, ANSWERS);
    const before = Number((await counted())?.split(' ')[0]);
    const made = await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? one : two).setUp.make(i % 3 ? session : other, FOLLOWS)));
    assert.equal(made.filter(Boolean).length, 1);
    assert.equal(Number((await counted())?.split(' ')[0]), before + 1);
  });

  test('broken off at any part, nothing of it is there, the answers are, and the next press makes it', async () => {
    const session = await signsIn('broken@example.com', await invite('broken@example.com'));
    await one.setUp.answer(session, ANSWERS);
    const before = await counted();
    await trying.directly("create function breaks() returns trigger language plpgsql as $$ begin raise exception 'broken'; end $$");
    for (const [table, when] of [['company', 'insert'], ['entry', 'insert'], ['legal_company', 'insert'], ['company_setting', 'insert'], ['company_invitation', 'update'], ['session', 'update'], ['log', 'insert']]) {
      await trying.directly(`create trigger breaks before ${when} on ${table} for each row execute function breaks()`);
      try { await assert.rejects(one.setUp.make(session, FOLLOWS), /./, table); } finally { await trying.directly(`drop trigger breaks on ${table}`); }
      assert.equal(await counted(), before, `${table}: something of it stayed`);
      assert.deepEqual((await one.setUp.read(session))?.answers, ANSWERS);
    }
    assert.equal(await one.setUp.make(session, FOLLOWS), true);
  });

  test('by hand, with the role of the app, nobody makes a company without an invitation that holds, and with one only that company', async () => {
    const key = await invite('hand@example.com');
    const planned = (await newest('hand@example.com'))?.company ?? '';
    const make = async (what: Record<string, string>, id: string) => byHand(async (ask) => { await names(ask, { company: id, ...what }); await ask('insert into company (id, name) values ($1, $2)', [id, 'By hand']); });
    const other = '10000000-0000-4000-8000-0000000000ff';
    await assert.rejects(make({}, other), /row-level security/);
    await assert.rejects(make({ invitation: mark(key).toString('hex') }, planned), /row-level security/, 'nobody has taken it up');
    const session = await signsIn('hand@example.com', key);
    const [account] = await trying.directly<{ id: string }>("select id from account where address = 'hand@example.com'");
    const [amina] = await trying.directly<{ id: string }>("select id from account where address = 'amina@example.com'");
    await assert.rejects(make({ account: account?.id ?? '' }, other), /row-level security/, 'another company than that of the invitation');
    await assert.rejects(make({ account: amina?.id ?? '', invitation: mark(key).toString('hex') }, planned), /row-level security/, 'somebody else');
    await make({ account: account?.id ?? '' }, planned);   // this one is right, and is not kept
    // Nor can they make an invitation last longer, or begin anew, or give it to somebody else.
    for (const sql of ["until = until + interval '1 day'", "address = 'x@example.com'", `account = '${amina?.id}'`, `company = '${other}'`]) {
      await byHand(async (ask) => { await names(ask, { account: account?.id ?? '' }); await assert.rejects(ask(`update company_invitation set ${sql}`), /stays with whom/); });
    }
    await one.setUp.answer(session, ANSWERS);
    await one.setUp.make(session, FOLLOWS);
    await byHand(async (ask) => { await names(ask, { account: account?.id ?? '' }); await assert.rejects(ask('update company_invitation set used = null'), /stays over/); });
    await assert.rejects(make({ account: account?.id ?? '' }, planned), /row-level security/, 'it is used');
    // And nobody changes or removes one past the settings.
    for (const sql of ["update company set name = 'x'", 'delete from company']) await byHand(async (ask) => { await names(ask, { company: planned }); await assert.rejects(ask(sql), /permission denied/); });
  });

  test('an account that is there already is used, also for a second company', async () => {
    const session = await signsIn('chen@example.com', await invite('chen@example.com'));
    assert.deepEqual((await one.signIn.read(session))?.companies, [b.id]);
    await one.setUp.answer(session, ANSWERS);
    assert.equal(await one.setUp.make(session, FOLLOWS), true);
    const is = await one.signIn.read(session);
    assert.equal(is?.companies.length, 2);
    assert.notEqual(is?.company, b.id);
    assert.equal((await trying.directly("select from account where address = 'chen@example.com'")).length, 1);
  });

  test('a name of one letter, of 200, in other writings and with signs a program could trip over is kept as it is', async () => {
    const all = ['X', '漢'.repeat(200), 'شركة الورد', 'O\'Brien & "Söhne" <script>; drop table company;--', '🙂🙂', '$1 \\ %s {{x}} ${y}'];
    for (const [i, name] of all.entries()) {
      const session = await signsIn(`name${i}@example.com`, await invite(`name${i}@example.com`));
      await one.setUp.answer(session, { ...ANSWERS, name });
      assert.equal(await one.setUp.make(session, FOLLOWS), true, name);
      const id = (await one.signIn.read(session))?.company ?? '';
      assert.equal((await one.of(id).readCompany(id))?.name, name);
    }
  });

  test('the records are ready for a second legal company, and there is one main one', async () => {
    const { id } = await founded('legal@example.com');
    const add = (main: boolean) => trying.directly(`insert into legal_company (company, main, name, country, currency, dates, numbers, zone) values ('${id}', ${main}, 'Blue Kettle South', 'AU', 'AUD', 'dd/MM/yyyy', '1,234,567.89', 'Australia/Sydney')`);
    await add(false);
    await assert.rejects(add(true), /legal_company_company_idx/);
    assert.equal((await one.of(id).readCompany(id))?.name, 'Blue Kettle');
    assert.equal((await one.of(id).readSettings())?.settings.country, 'NZ');
  });
});

describe('the first person, and the settings', () => {
  const gus = { id: '20000000-0000-4000-8000-0000000000e1', name: 'Gus Example' };

  test('they hand over to somebody with an entry that holds, and to nobody else. Nobody is ever left without one', async () => {
    const { id, who } = await founded('first@example.com');
    const own = one.of(id);
    assert.equal(await own.admit(gus, 'gus@example.com', who), 'let-in');
    const bo = (await one.of(a.id).readSettings())?.people.find(({ name }) => name === 'Bo Example');
    for (const to of [who.id, bo?.id ?? '', '20000000-0000-4000-8000-0000000000ef']) assert.equal(await own.handOver(who, to), false);
    assert.equal(await own.dismiss(who.id, who), 'first-person');
    assert.equal(await own.endEntry(who.id), 'first-person');
    assert.equal(await own.handOver(who, gus.id), true);
    assert.equal(await own.handOver(who, who.id), false, 'they are not the first person any more');
    assert.equal(await own.changeSetting(who, { setting: 'size', value: '51-200' }), false);
    assert.equal(await own.firstAddress(), 'gus@example.com');
    assert.equal(await own.dismiss(who.id, gus), 'ended');
    assert.equal(await own.dismiss(who.id, gus), 'not-there');
    assert.equal(await own.handOver(gus, who.id), false, 'somebody who has left');
    assert.deepEqual((await own.readLog({ most: 9 })).map(({ kind, who: by, forWhom }) => [kind, by, forWhom]), [
      ['entry-ended', 'Gus Example', 'fay'], ['first-person-changed', 'fay', 'Gus Example'], ['let-in', 'fay', 'Gus Example'], ['let-in', 'fay', 'fay'], ['company-set-up', 'fay', undefined],
    ]);
    await assert.rejects(trying.directly(`update company_setting set first_person = null where company = '${id}'`), /not-null/);
    await assert.rejects(trying.directly(`update company_setting set first_person = '${bo?.id}' where company = '${id}'`), /foreign key/);
  });

  test('handing over to somebody and ending their entry at the same moment: one of the two comes first, and there is always a first person who can sign in', async () => {
    const { id, who } = await founded('race@example.com');
    const seen = new Set<string>();
    for (let i = 0; i < 16; i += 1) {
      const next = { id: `20000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`, name: `Next ${i}` };
      await one.of(id).admit(next, `next${i}@example.com`, who);
      const first = await one.of(id).readFirst() ?? '';
      const both = [() => one.of(id).handOver({ id: first, name: 'X' }, next.id), () => two.of(id).dismiss(next.id, who)];
      const [over, ended] = (i % 2 ? await Promise.all(both.map((work) => work())) : (await Promise.all(both.reverse().map((work) => work()))).reverse());
      seen.add(`${over} ${ended}`);
      const { people = [], first: now } = await one.of(id).readSettings() ?? {};
      assert.ok(people.some((person) => person.id === now), `turn ${i}: ${over}, ${ended}`);
    }
    for (const how of seen) assert.ok(['true first-person', 'false ended'].includes(how), how);
  });

  test('each setting is changed with its line, which never says the value. The country brings what follows from it, and the same again is no change', async () => {
    const { id, who } = await founded('change@example.com');
    const own = one.of(id);
    for (const [setting, value] of [['name', 'Green Kettle'], ['currency', 'EUR'], ['dates', 'dd.MM.yyyy'], ['numbers', '1.234.567,89'], ['zone', 'Europe/Berlin'], ['size', '1-10']] as const) {
      for (let twice = 0; twice < 2; twice += 1) assert.equal(await own.changeSetting(who, { setting, value }), true);
      assert.equal((await own.readSettings())?.settings[setting], value);
    }
    const follows = { country: 'GB', currency: 'GBP', dates: 'dd/MM/yyyy', numbers: '1,234,567.89', zone: 'Europe/London' };
    await own.changeSetting(who, { setting: 'country', follows });
    these((await own.readSettings())?.settings, { name: 'Green Kettle', size: '1-10', ...follows });
    assert.equal((await own.readCompany(id))?.name, 'Green Kettle');
    const key = (await own.readParts()).legalCompanies.find(({ main }) => main)?.id;
    assert.deepEqual((await own.readLog({ most: 20 })).filter(({ kind }) => ['company-changed', 'part-renamed'].includes(kind)).map(({ kind, fields }) => ({ kind, fields })), [
      ...['country', 'size', 'zone', 'numbers', 'dates', 'currency'].map((setting) => ({ kind: 'company-changed', fields: { setting } })), { kind: 'part-renamed', fields: { part: 'legal-company', key } }]);
  });

  test('they say what they are called: it stands in the log from then on, the older lines keep the old name, and the list knows that it is done', async () => {
    const { id, who } = await founded('name@example.com');
    const own = one.of(id);
    assert.equal(await own.changeName(who, 'Fay Example'), true);
    assert.deepEqual((await own.readLog({ most: 9 })).map(({ kind, who: by }) => [kind, by]), [['name-changed', 'Fay Example'], ['let-in', 'fay'], ['company-set-up', 'fay']]);
    assert.deepEqual(await own.readNext(), [{ thing: 'your-name', how: 'done' }]);
    assert.equal(await own.changeName({ ...who, id: gus.id }, 'X'), false);
  });

  test('one of the list is put away, brought back, and done with the act that does it or not at all. No other company notices', async () => {
    const { id } = await founded('list@example.com');
    const own = one.of(id);
    const others = await one.of(a.id).readNext();
    await own.changeNext('teams', true);
    await own.changeNext('teams', true);
    assert.deepEqual(await own.readNext(), [{ thing: 'teams', how: 'put-away' }]);
    await own.changeNext('teams', false);
    assert.deepEqual(await own.readNext(), []);
    const pool = new Pool({ connectionString: trying.appAddress });
    try {
      const act = actingIn(askWithin(pool), id);
      const line = { kind: 'company-changed', who: gus, fields: { setting: 'name' } };
      await assert.rejects(act(line, async (ask) => { await nextDone(ask, id, 'places'); throw new Error('broke'); }), /broke/);
      assert.deepEqual(await own.readNext(), []);
      await act(line, (ask) => nextDone(ask, id, 'places'));
    } finally { await pool.end(); }
    assert.deepEqual(await own.readNext(), [{ thing: 'places', how: 'done' }]);
    assert.deepEqual(await one.of(a.id).readNext(), others);
  });
});

test('the made-up companies are made in the same way, once, and older ones get what they have not', async () => {
  const fresh = await startTryingRecords();
  const records = openRecords(fresh.shapeAddress, { onLost: () => undefined });
  try {
    await records.shape();
    // One that is there already from an older start, bare and under a key of its own.
    await fresh.directly("insert into company (name) values ('Seven Kites Travel')");
    const first = await fresh.madeUp();
    assert.deepEqual(await fresh.madeUp(), first);
    assert.deepEqual(first.map(({ name }) => name), ['Paper Lantern Bakery', 'Seven Kites Travel']);
    assert.equal((await fresh.directly(`select from company_invitation where used is not null and not (${HOLDS})`)).length, 1, 'the one that was not there has used its invitation up');
    const app = openRecords(fresh.appAddress, { onLost: () => undefined });
    try { for (const { id } of first) assert.equal((await app.of(id).readSettings())?.people.length, 3); } finally { await app.close(); }
  } finally { await records.close(); await fresh.stop(); }
});

test('somebody makes their company while it is looked up who they are: they are somebody all the time', async () => {
  const session = await signsIn('between@example.com', await invite('between@example.com'));
  await one.setUp.answer(session, ANSWERS);
  const pool = new Pool({ connectionString: trying.appAddress });
  try {
    let made: boolean | undefined;
    // The company is there right after the first of the two questions about what they have.
    const together: Together = (named, work) => askTogether(pool)(named, (ask) => work(async (sql, values) => {
      const found = await ask(sql, values);
      if (made === undefined && /from (account_company|company_invitation)/.test(sql)) { made = false; made = await one.setUp.make(session, FOLLOWS); }
      return found as never;
    }));
    const is = await signInRecords(async () => [], askWithin(pool), together).read(session);
    assert.equal(made, true);
    assert.equal(is?.companies.length, 1);
  } finally { await pool.end(); }
});
