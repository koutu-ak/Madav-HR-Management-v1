import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { Client } from 'pg';
import { openRecords, type EmailTurn, type Records } from '../src/index.ts';
import { person, startLogRecords } from './log-records.ts';

let open: Awaited<ReturnType<typeof startLogRecords>>;
let one: Records;
let two: Records;
const content = { subject: 'Your code', text: 'It is 84250.', html: '<p>It is 84250.</p>' };
const email = (to = 'amina@example.com') => ({ kind: 'log-keep-shorter', to, content });
const HOLD = 60_000;
before(async () => {
  open = await startLogRecords();
  [one, two] = [openRecords(open.trying.appAddress, { onLost: () => undefined }), openRecords(open.trying.appAddress, { onLost: () => undefined })];
});
after(async () => { await one?.close(); await two?.close(); await open?.trying.stop(); });
beforeEach(() => open.trying.directly('truncate email_turn, email, email_from_us'));

/** An act of a company with its email: the log gets shorter than it was. It can be done many times. */
async function putOf(company: string, to?: string): Promise<void> {
  await one.of(company).changeLogKeep(person(1), 60);
  await one.of(company).changeLogKeep(person(1), 12, () => email(to));
}
/** Asks with the role of the app past its front door, in the name of a company or of none. Nothing of it is kept. */
function openPool(address: string) {
  const client = new Client({ connectionString: address });
  const ready = client.connect();
  return Object.assign(async (company: string, sql: string) => {
    await ready;
    await client.query('begin');
    try { await client.query("select set_config('madav.company', $1, true)", [company]); await client.query(sql); } finally { await client.query('rollback'); }
  }, { end: async () => { await ready; await client.end(); } });
}
const all = () => open.trying.directly<{ company: string; state: string; content: unknown; address: string; kind: string; asked: Date; ended: Date | null }>('select * from email order by asked');
const turns = async () => (await open.trying.directly<{ count: number }>('select count(*)::int as count from email_turn'))[0]?.count;
const take = async (records = one, hold = HOLD) => { const turn = await records.emails.take(hold); assert.ok(turn); return turn; };

test('the email and its act are kept together, or neither is', async () => {
  const { a } = open;
  await putOf(a.id);
  assert.deepEqual([(await all()).length, await turns()], [1, 1]);
  await one.of(a.id).changeLogKeep(person(1), 60);
  const before = await one.of(a.id).readLogKeep();
  // The line of the log cannot be written: no act, and no email.
  await open.trying.directly('revoke insert on log from madav_app');
  await assert.rejects(one.of(a.id).changeLogKeep(person(1), 6, () => email()), /permission denied/);
  await open.trying.directly('grant insert on log to madav_app');
  assert.deepEqual([await all().then((found) => found.length), await turns(), await one.of(a.id).readLogKeep()], [1, 1, before]);
  // The email cannot be written: no act either.
  await assert.rejects(one.of(a.id).changeLogKeep(person(1), 6, () => email('a@example.com\nBcc: b@example.com')), /violates check/);
  assert.deepEqual([await turns(), await one.of(a.id).readLogKeep()], [1, before]);
});

test('an email of a company is seen by that company alone, and who sends finds those of all', async () => {
  const { a, b } = open;
  await putOf(a.id);
  await putOf(b.id, 'chen@example.com');
  await one.emails.putFromUs({ ...email('alarms@example.com'), kind: 'alarm' });
  const reached = [];
  for (let i = 0; i < 3; i += 1) { const turn = await take(); reached.push([turn.company, (await one.emails.begin(turn, HOLD, 0))?.to]); }
  assert.deepEqual(new Map(reached as [string | undefined, string][]), new Map([[a.id, 'amina@example.com'], [b.id, 'chen@example.com'], [undefined, 'alarms@example.com']]));
  assert.equal(await one.emails.take(HOLD), undefined);
  // A turn that names the wrong company finds nothing there.
  const [turn] = await open.trying.directly<EmailTurn>(`select id, next::text as until from email_turn where company = '${a.id}'`);
  assert.ok(turn);
  assert.equal(await one.emails.begin({ ...turn, company: b.id }, HOLD, 0), undefined);
});

test('once an email is over, what it says is gone, and to whom, when and of what kind stay', async () => {
  await putOf(open.a.id);
  const turn = await take();
  const begun = await one.emails.begin(turn, HOLD, 0);
  assert.deepEqual([begun?.kind, begun?.to, begun?.content], ['log-keep-shorter', 'amina@example.com', content]);
  await one.emails.end(turn, 'sent', false);
  const [left] = await all();
  assert.deepEqual([left?.content, left?.address, left?.kind, left?.state, left?.ended instanceof Date, await turns()], [null, 'amina@example.com', 'log-keep-shorter', 'sent', true, 0]);
  const everything = JSON.stringify(await open.trying.directly('select * from email_turn t full join email e on true full join email_from_us u on true'));
  assert.doesNotMatch(everything, /84250|Your code/);
});

test('in the trial the content stays, and the page finds it: the newest first, of every company, and how many wait', async () => {
  await putOf(open.a.id, 'first@example.com');
  const turn = await take();
  await one.emails.end(turn, 'sent', true);
  await putOf(open.b.id, 'second@example.com');
  await one.emails.putFromUs(email('third@example.com'));
  const { emails, waiting } = await two.emails.newest(20);
  assert.deepEqual(emails.map(({ to, state }) => [to, state]), [['third@example.com', 'waiting'], ['second@example.com', 'waiting'], ['first@example.com', 'sent']]);
  assert.deepEqual([waiting, emails[2]?.content], [2, content]);
  assert.deepEqual((await one.emails.newest(1)).emails.map(({ to }) => to), ['third@example.com']);
});

test('two at once: each email is taken by one alone, in its turn', async () => {
  for (let i = 0; i < 200; i += 1) await one.emails.putFromUs(email(`person-${i}@example.com`));
  const taken: EmailTurn[] = [];
  await Promise.all([one, two].flatMap((records) => Array.from({ length: 4 }, async () => {
    for (let turn = await records.emails.take(HOLD); turn; turn = await records.emails.take(HOLD)) taken.push(turn);
  })));
  assert.deepEqual([taken.length, new Set(taken.map(({ id }) => id)).size], [200, 200]);
});

test('who dies with an email loses it after the hold. The next one hears that it may have gone out, and the first has no say any more', async () => {
  await one.emails.putFromUs(email());
  const begun = await one.emails.begin(await take(one, 200), 200, 0);
  assert.ok(begun);
  assert.deepEqual([begun.doubts, begun.tries], [0, 1]);
  const first = begun.turn;
  assert.equal(await two.emails.take(HOLD), undefined, 'it is held');
  await wait(300);
  const taken = await take(two);
  assert.equal(await one.emails.begin(first, HOLD, 0), undefined, 'the first wakes up before the second has begun');
  const next = await two.emails.begin(taken, HOLD, 0);
  assert.ok(next);
  const second = next.turn;
  assert.deepEqual([second.id, next.doubts, next.tries], [first.id, 1, 2]);
  assert.ok(next.since >= 200);
  assert.equal(await one.emails.begin(first, HOLD, 0), undefined);
  await one.emails.again(first, 0);
  await one.emails.end(first, 'given-up', false);
  assert.equal(await one.emails.take(HOLD), undefined, 'the second still holds it');
  // But that it went out is true, whoever says it.
  await one.emails.end(first, 'sent', false);
  assert.deepEqual([await two.emails.begin(second, HOLD, 0), await turns()], [undefined, 0]);
});

test('what did not go out waits for its pause, and counts no doubt', async () => {
  await one.emails.putFromUs(email());
  const begun = await one.emails.begin(await take(), HOLD, 0);
  assert.ok(begun);
  await one.emails.again(begun.turn, 300, 0);
  assert.equal(await one.emails.take(HOLD), undefined);
  await wait(400);
  const next = await one.emails.begin(await take(), HOLD, 0);
  assert.deepEqual([next?.doubts, next?.tries], [0, 2]);
});

test('the same email from us, put there twice with one key, stands there once', async () => {
  const id = randomUUID();
  await Promise.all([one, two, one].map((records) => records.emails.putFromUs({ ...email(), id })));
  assert.equal(await turns(), 1);
});

test('an address that does not exist is marked, at once or later, and the next email that arrives takes the mark away', async () => {
  const mine = one.of(open.a.id);
  const send = async (to: string, how: 'sent' | 'no-such-address') => { await putOf(open.a.id, to); const turn = await take(); await one.emails.end(turn, how, false); return turn; };
  await send('gone@example.com', 'no-such-address');
  const later = await send('Later@example.com', 'sent');
  await send('here@example.com', 'sent');
  const unreached = async (records = mine) => (await records.unreached(['GONE@example.com', 'later@example.com', 'here@example.com', 'never@example.com'])).map(({ address }) => address);
  assert.deepEqual(await unreached(), ['gone@example.com']);
  await two.emails.refusedLater(later, false);
  assert.deepEqual(await unreached(), ['Later@example.com', 'gone@example.com']);
  assert.deepEqual(await unreached(one.of(open.b.id)), [], 'another company learns nothing of it');
  await send('gone@example.com', 'sent');
  assert.deepEqual(await unreached(), ['Later@example.com']);
  // It is refused before this app has written down that it was sent: then it is not sent once more.
  await putOf(open.a.id, 'quick@example.com');
  const quick = await take();
  await one.emails.refusedLater(quick, false);
  await one.emails.end(quick, 'sent', false);
  assert.deepEqual([(await mine.unreached(['quick@example.com'])).length, await turns()], [1, 0]);
});

test('the table of the turns holds three things and no more, and a line of it never stands without its email, nor an email that waits without its line', async () => {
  const columns = await open.trying.directly<{ name: string }>("select attname::text as name from pg_attribute where attrelid = 'email_turn'::regclass and attnum > 0 and not attisdropped order by attnum");
  assert.deepEqual(columns.map(({ name }) => name), ['id', 'company', 'next'], 'nothing of a company but its key: docs/reference/companies.md');
  const { a } = open;
  // Whoever puts an email there by a question of their own brings its turn along.
  await open.trying.directly(`insert into email (company, kind, address, content) values ('${a.id}', 'test', 'bo@example.com', '{}')`);
  await open.trying.directly("insert into email_from_us (kind, address, content) values ('test', 'bo@example.com', '{}')");
  assert.deepEqual(await open.trying.directly('select company from email_turn order by company'), [{ company: a.id }, { company: null }]);
  // A turn alone is refused, also to the owner of the tables and beyond.
  await assert.rejects(open.trying.directly(`insert into email_turn (id, company) values (gen_random_uuid(), '${a.id}')`), /Only an email itself writes its turn/);
  // The turn cannot be written: no email either.
  await open.trying.directly('revoke insert on email_turn from madav_app');
  await assert.rejects(one.emails.putFromUs(email()), /permission denied/);
  await assert.rejects(putOf(a.id), /permission denied/);
  await open.trying.directly('grant insert on email_turn to madav_app');
  assert.deepEqual([await turns(), (await all()).length], [2, 1]);
  // And when one is over, both say so.
  for (let turn = await one.emails.take(HOLD); turn; turn = await one.emails.take(HOLD)) await one.emails.end(turn, 'sent', false);
  assert.deepEqual([await turns(), (await all()).map(({ state }) => state)], [0, ['sent']]);
});

test('two companies can have an email under the same key: each act is kept, and each email goes its own way', async () => {
  const { a, b } = open;
  const id = randomUUID();
  const put = async (company: string, to: string) => {
    await one.of(company).changeLogKeep(person(1), 60);
    await one.of(company).changeLogKeep(person(1), 12, () => ({ ...email(to), id }));
  };
  await put(a.id, 'amina@example.com');
  await put(b.id, 'chen@example.com');
  await one.emails.putFromUs({ ...email('alarms@example.com'), id });
  // In the same company it stands there once.
  await put(a.id, 'amina@example.com');
  assert.equal(await turns(), 3);
  const first = await take();
  const begun = await one.emails.begin(first, HOLD, 0);
  assert.ok(begun);
  await one.emails.end(begun.turn, 'sent', false);
  assert.deepEqual((await open.trying.directly<{ state: string }>('select state from email union all select state from email_from_us order by state')).map(({ state }) => state), ['sent', 'waiting', 'waiting']);
  assert.equal(await turns(), 2);
});

test('the companies come in turn: who was not served lately goes first, then who was served longest ago, and who has enough on its way is passed over', async () => {
  const { a, b } = open;
  for (let i = 0; i < 3; i += 1) await putOf(a.id);
  await putOf(b.id);
  await one.emails.putFromUs(email());
  const next = async (turns: Parameters<Records['emails']['take']>[1]) => (await one.emails.take(HOLD, turns))?.company;
  assert.equal(await next({ recent: [undefined, a.id] }), b.id);
  assert.equal(await next({ recent: [a.id, b.id, undefined], full: [a.id] }), undefined);   // from us
  assert.equal(await next({ recent: [b.id, undefined, a.id] }), a.id, 'nobody else has one that waits');
  assert.equal(await one.emails.take(HOLD, { full: [a.id] }), undefined);
  assert.equal(await turns(), 5);
});

test('how often an email may have gone out is counted before it is sent. Under a key the service knows, all of it counts once', async () => {
  await one.emails.putFromUs(email());
  const go = async (keys: number) => { await wait(15); const begun = await one.emails.begin(await take(one, 10), 10, keys); assert.ok(begun); return [begun.doubts, begun.keyed]; };
  assert.deepEqual([await go(HOLD), await go(HOLD), await go(HOLD)], [[0, true], [1, true], [1, true]]);
  assert.deepEqual([await go(0), await go(0)], [[1, false], [2, false]]);
});

test('nobody can leave an email without its turn: the turn goes, stops or moves on only with an email that is over', async () => {
  const { a } = open;
  await putOf(a.id);
  await one.emails.putFromUs(email());
  const pool = openPool(open.trying.appAddress);
  try {
    // With the role of the app, by hand, and in the company's name too.
    for (const sql of ['delete from email_turn', 'update email_turn set next = null', "update email_turn set next = now() + interval '1 year'", 'update email_turn set company = gen_random_uuid()', 'update email_turn set id = gen_random_uuid()']) {
      for (const company of ['', a.id]) await assert.rejects(pool(company, sql), /The turn of an email (goes only when the email is over|stays with it)/, sql);
    }
    const turn = await take();
    await one.emails.end(turn, 'sent', false);
    for (const table of ['email', 'email_from_us']) {
      await open.trying.directly(`update ${table} set state = 'sent', ended = now() where state = 'waiting'`);
      await assert.rejects(pool(a.id, `update ${table} set state = 'waiting', ended = null, content = '{}'`), /one that is over stays over/);
      await assert.rejects(pool(a.id, `update ${table} set id = gen_random_uuid()`), /An email keeps its key/);
    }
  } finally { await pool.end(); }
});
