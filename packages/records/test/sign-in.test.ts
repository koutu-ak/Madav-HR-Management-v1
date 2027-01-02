import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { Client } from 'pg';
import { madeUp, openRecords, type CodeToTry, type KeptCompany, type Records, type TryingRecords } from '../src/index.ts';
import { connected, startLogRecords } from './log-records.ts';

const AMINA = 'amina@example.com';
const ELI = 'eli@example.com';
const STRANGE = 'nobody.here@example.com';
const MINUTE = 60_000;
const [BAKERY, TRAVEL] = madeUp;

let trying: TryingRecords;
let a: KeptCompany;
let b: KeptCompany;
// Two copies of the app, each with connections of its own.
let one: Records;
let two: Records;
before(async () => {
  ({ trying, a, b } = await startLogRecords());
  await trying.people();
  one = openRecords(trying.appAddress, { onLost: () => undefined });
  two = openRecords(trying.appAddress, { onLost: () => undefined });
});
after(async () => {
  await one?.close();
  await two?.close();
  await trying?.stop();
});
beforeEach(() => trying.directly('delete from session; delete from sign_in; delete from sign_in_tries; delete from sign_in_wrong; delete from known_browser; update entry set ended = null'));

const mark = (words: string): Buffer => createHash('sha256').update(words).digest();
const email = (to: string, kind = 'sign-in-code') => ({ kind, to, content: { subject: 'A made-up email', text: kind, html: `<p>${kind}</p>` } });
/** A browser, as the server makes one: its key, and the codes it was sent. Here the mark of a code is made from both, as there. */
function browserAt(records: Records, name = randomBytes(8).toString('hex')) {
  let key = mark(name);
  let codes = 0;
  let code = '';
  const own = (typed: string) => mark(`${key.toString('hex')} ${typed}`);
  const to = (typed: string, more: Partial<CodeToTry> = {}): CodeToTry => ({
    browser: key, code: own(typed), session: randomBytes(32), newBrowser: randomBytes(32), stays: 12 * 60 * MINUTE,
    second: { code: own('the second code'), email: (address) => email(address) }, waits: (address) => email(address, 'sign-in-waits'), ...more,
  });
  return {
    code: () => code,
    key: () => key,
    async asks(address: string) { codes += 1; const next = `code ${codes}`; const answer = await records.signIn.ask({ address, browser: key, code: own(next), email: email(address) }); if (answer.state === 'sent') code = next; return answer; },
    tries: (typed: string, more?: Partial<CodeToTry>, at = records) => at.signIn.try(to(typed, more)),
    /** Signs in, and keeps the new key, as a browser does. */
    async signsIn(address: string, more: Partial<CodeToTry> = {}) {
      await this.asks(address);
      const what = to(code, more);
      const answer = await records.signIn.try(what);
      if (answer.state === 'signed-in') key = what.newBrowser;
      return { answer, session: what.session };
    },
  };
}
const emailsTo = async (address: string) => (await trying.directly<{ kind: string }>(`select kind from email_from_us where address = '${address}' order by asked, id`)).map(({ kind }) => kind);
const forgetEmails = () => trying.directly('truncate email, email_from_us, email_turn');
const linesOf = async (company: KeptCompany, records = one) => (await records.of(company.id).readLog({ most: 20 })).map(({ kind, who, forWhom }) => [kind, who ?? null, forWhom ?? null]);
/** So much time goes by for everything that has to do with signing in. */
const later = (minutes: number) => trying.directly(`update sign_in set asked = asked - interval '${minutes} minutes'; update session set began = began - interval '${minutes} minutes', until = until - interval '${minutes} minutes';
  update sign_in_tries set wrong_since = wrong_since - interval '${minutes} minutes', codes_since = codes_since - interval '${minutes} minutes', waits_until = waits_until - interval '${minutes} minutes';
  update sign_in_wrong set quarter = quarter - interval '${minutes} minutes'; update known_browser set since = since - interval '${minutes} minutes'`);

describe('a code', () => {
  test('it signs in once. The person is known by their company, and the log has the line', async () => {
    const browser = browserAt(one);
    assert.deepEqual(await browser.asks(AMINA), { state: 'sent', again: MINUTE });
    const session = randomBytes(32);
    const first = await browser.tries('code 1', { session });
    assert.equal(first.state, 'signed-in');
    assert.ok(first.state === 'signed-in' && Math.abs(first.until.getTime() - Date.now() - 12 * 60 * MINUTE) < MINUTE);
    const is = await two.signIn.read(session);
    assert.deepEqual([is?.company, is?.companies], [a.id, [a.id]]);
    assert.deepEqual(await one.of(a.id).readEntry(is?.account ?? ''), { id: BAKERY?.people[0]?.id, name: 'Amina Example' });
    assert.equal(await one.of(b.id).readEntry(is?.account ?? ''), undefined, 'the other company does not know them');
    assert.deepEqual((await linesOf(a))[0], ['signed-in', 'Amina Example', null]);
    assert.deepEqual(await browser.tries('code 1'), { state: 'over' });
    assert.equal(await one.signIn.read(randomBytes(32)), undefined);
  });

  test('the same code at the same moment in both copies of the app opens once', async () => {
    for (let turn = 0; turn < 5; turn += 1) {
      const browser = browserAt(one);
      await browser.asks(['bo', 'chen', 'dita', 'amina', 'bo'][turn] + '@example.com');
      const answers = await Promise.all([one, two, one, two].map((at) => browser.tries('code 1', {}, at)));
      assert.deepEqual(answers.map(({ state }) => state).sort(), ['over', 'over', 'over', 'signed-in']);
    }
    assert.deepEqual(await trying.directly('select count(*)::int as n from session'), [{ n: 5 }]);
  });

  test('it holds for ten minutes, and the sign-in for as long as was asked', async () => {
    const browser = browserAt(one);
    await browser.asks(AMINA);
    await later(9.9);
    assert.equal(await one.signIn.asked(browser.key()), true);
    await later(0.2);
    assert.equal(await one.signIn.asked(browser.key()), false);
    assert.deepEqual(await browser.tries('code 1'), { state: 'over' });
    for (const [stays, holds] of [[12 * 60, 12 * 60 - 1], [30 * 24 * 60, 30 * 24 * 60 - 1]] as const) {
      const { session } = await browserAt(one).signsIn(AMINA, { stays: stays * MINUTE });
      await later(holds);
      assert.ok(await one.signIn.read(session), `after ${holds} minutes`);
      await later(2);
      assert.equal(await one.signIn.read(session), undefined, `after ${holds + 2} minutes`);
    }
  });

  test('a new one comes after a minute at the earliest, and only the newest counts', async () => {
    await forgetEmails();
    const browser = browserAt(one);
    await browser.asks(AMINA);
    const soon = await one.signIn.ask({ address: AMINA, browser: browser.key(), code: mark('not sent'), email: email(AMINA) });
    assert.ok(soon.state === 'sent' && soon.before && soon.again > 0 && soon.again <= MINUTE);
    assert.deepEqual(await emailsTo(AMINA), ['sign-in-code'], 'nothing was sent the second time');
    await later(1.01);
    assert.deepEqual(await browser.asks(AMINA), { state: 'sent', again: MINUTE });
    assert.deepEqual(await emailsTo(AMINA), ['sign-in-code', 'sign-in-code']);
    assert.equal((await browser.tries('code 1')).state, 'wrong');
    assert.equal((await browser.tries(browser.code())).state, 'signed-in');
  });

  test('it works in the browser that asked for it, and in no other', async () => {
    const browser = browserAt(one);
    await browser.asks(AMINA);
    const other = browserAt(one);
    assert.deepEqual(await other.tries('code 1'), { state: 'over' });
    await other.asks(AMINA);
    assert.deepEqual(await other.tries('code 1', { code: mark(`${browser.key().toString('hex')} code 1`) }), { state: 'wrong' }, 'not even with the mark of the other one');
    assert.equal((await browser.tries('code 1')).state, 'signed-in');
  });

  test('five wrong ones: it waits 15 minutes, the person is told once, and the log of each of their companies has the line', async () => {
    await forgetEmails();
    const browser = browserAt(one);
    await browser.asks(ELI);
    // Spread over both copies, at the same moment.
    const answers = await Promise.all([one, two, one, two, one].map((at) => browser.tries('wrong', {}, at)));
    assert.deepEqual(answers.map(({ state }) => state).sort(), ['waits', 'wrong', 'wrong', 'wrong', 'wrong']);
    assert.deepEqual(await emailsTo(ELI), ['sign-in-code', 'sign-in-waits']);
    for (const company of [a, b]) assert.deepEqual((await linesOf(company))[0], ['sign-in-waits', null, 'Eli Example']);
    // The right code is not looked at any more, and another browser gets none.
    assert.equal((await browser.tries('code 1')).state, 'over');
    const waits = await browserAt(two).asks(ELI);
    assert.ok(waits.state === 'waits' && waits.left > 14 * MINUTE && waits.left <= 15 * MINUTE);
    assert.deepEqual(await emailsTo(ELI), ['sign-in-code', 'sign-in-waits']);
    await later(14.9);
    assert.equal((await browserAt(one).asks(ELI)).state, 'waits');
    await later(0.2);
    assert.equal((await browserAt(one).signsIn(ELI)).answer.state, 'signed-in');
  });

  test('while an address waits, no code for it is looked at, also not a right one that was sent before', async () => {
    const [early, stranger] = [browserAt(one), browserAt(two)];
    await early.asks(AMINA);
    await stranger.asks(AMINA);
    for (let i = 0; i < 5; i += 1) await stranger.tries('wrong');
    assert.equal((await early.tries('code 1')).state, 'waits');
    assert.deepEqual(await trying.directly('select count(*)::int as n from session'), [{ n: 0 }]);
  });

  test('five browsers at the same moment, in both copies of the app: their wrong codes count together, and so do the codes they ask for', async () => {
    for (const address of [AMINA, 'chen@example.com', STRANGE]) {
      const browsers = Array.from({ length: 9 }, (_, i) => browserAt(i % 2 ? one : two));
      const asked = await Promise.all(browsers.map((browser) => browser.asks(address)));
      assert.equal(asked.filter(({ state }) => state === 'sent').length, 5, address);
      const sent = browsers.filter((_, i) => asked[i]?.state === 'sent');
      const answers = await Promise.all(sent.map((browser) => browser.tries('wrong')));
      assert.deepEqual(answers.map(({ state }) => state).sort(), ['waits', 'wrong', 'wrong', 'wrong', 'wrong'], address);
    }
  });

  test('wrong ones count together for all browsers that are not known, also hours apart, and not for ever', async () => {
    for (let i = 0; i < 4; i += 1) {
      const browser = browserAt(one);
      await browser.asks(AMINA);
      assert.equal((await browser.tries('wrong')).state, 'wrong');
      await later(60);
    }
    const fifth = browserAt(two);
    await fifth.asks(AMINA);
    assert.equal((await fifth.tries('wrong')).state, 'waits');
    await later(16);
    const again = browserAt(two);
    await again.asks(AMINA);
    assert.equal((await again.tries('wrong')).state, 'wrong');
    await later(24 * 60 + 1);
    await again.asks(AMINA);
    for (let i = 0; i < 4; i += 1) assert.equal((await again.tries('wrong')).state, 'wrong', 'the one of yesterday does not count');
  });

  test('a stranger who never stops does not lock out the browser the person has used before', async () => {
    const own = browserAt(one);
    assert.equal((await own.signsIn(AMINA)).answer.state, 'signed-in');
    for (let turn = 0; turn < 3; turn += 1) {
      const stranger = browserAt(two);
      await stranger.asks(AMINA);
      for (let i = 0; i < 5; i += 1) await stranger.tries('wrong');
      assert.equal((await browserAt(two).asks(AMINA)).state, 'waits');
      await later(1.1);
      assert.equal((await own.signsIn(AMINA)).answer.state, 'signed-in', `turn ${turn}`);
      await later(15);
    }
    // Its own wrong ones count for itself alone.
    await own.asks(AMINA);
    for (let i = 0; i < 5; i += 1) await own.tries('wrong');
    assert.equal((await own.asks(AMINA)).state, 'waits');
    assert.equal((await browserAt(two).signsIn(AMINA)).answer.state, 'signed-in');
  });

  test('no more than five codes go to one address in 15 minutes, whoever asks', async () => {
    await forgetEmails();
    const answers = [];
    for (let i = 0; i < 8; i += 1) answers.push((await browserAt(i % 2 ? one : two).asks(AMINA)).state);
    assert.deepEqual(answers, ['sent', 'sent', 'sent', 'sent', 'sent', 'waits', 'waits', 'waits']);
    assert.equal((await emailsTo(AMINA)).length, 5);
    await later(15.1);
    assert.equal((await browserAt(one).asks(AMINA)).state, 'sent');
  });

  test('many wrong ones for all addresses together: a browser that is not known needs two codes, and a known one does not', async () => {
    const known = browserAt(one);
    await known.signsIn(AMINA);
    await later(1.1);
    for (let i = 0; i < 5; i += 1) {
      const stranger = browserAt(i % 2 ? one : two);
      await stranger.asks(`address.${i}@example.com`);
      for (let k = 0; k < 4; k += 1) await stranger.tries('wrong');
    }
    await forgetEmails();
    const browser = browserAt(one);
    await browser.asks('chen@example.com');
    assert.deepEqual(await browser.tries('code 1'), { state: 'second' });
    assert.deepEqual(await emailsTo('chen@example.com'), ['sign-in-code', 'sign-in-code']);
    assert.deepEqual(await browser.tries('code 1'), { state: 'wrong' }, 'the first one is used up');
    assert.equal((await browser.tries('the second code')).state, 'signed-in');
    assert.equal((await known.signsIn(AMINA)).answer.state, 'signed-in');
    // Half an hour later one is enough again.
    await later(31);
    assert.equal((await browserAt(one).signsIn('dita@example.com')).answer.state, 'signed-in');
  });

  test('of many tries at the same moment no more are looked at with one code than are counted', async () => {
    const strangers = await Promise.all(Array.from({ length: 30 }, async (_, i) => { const stranger = browserAt(i % 2 ? one : two); await stranger.asks(`many.${i}@example.com`); return stranger; }));
    // Everybody has the right code at once. Who comes after twenty wrong ones needs a second.
    await Promise.all(strangers.slice(0, 20).map((stranger) => stranger.tries('wrong')));
    const people = ['amina', 'bo', 'chen', 'dita'].map((name) => `${name}@example.com`);
    const browsers = await Promise.all(people.map(async (address, i) => { const browser = browserAt(i % 2 ? one : two); await browser.asks(address); return browser; }));
    assert.deepEqual((await Promise.all(browsers.map((browser) => browser.tries('code 1')))).map(({ state }) => state), ['second', 'second', 'second', 'second']);
    assert.deepEqual(await trying.directly('select sum(wrong)::int as n from sign_in_wrong'), [{ n: 20 }], 'a right one is not counted');
  });

  test('an address nobody has an account for gets the same answers at every turn, and neither an email nor a line', async () => {
    await forgetEmails();
    const before = [await linesOf(a), await linesOf(b)];
    const told = async (address: string, records: Records) => {
      const browser = browserAt(records);
      const all: string[] = [];
      const say = (answer: { state: string }) => { all.push(answer.state); };
      say(await browser.asks(address));
      say({ state: String(await records.signIn.asked(browser.key())) });
      for (let i = 0; i < 4; i += 1) say(await browser.tries('wrong'));
      say(await browser.asks(address));
      say(await browser.tries('wrong'));
      say(await browser.tries('wrong'));
      say(await browser.asks(address));
      say({ state: String(await records.signIn.asked(browser.key())) });
      return all;
    };
    const strange = await told(STRANGE, one);
    assert.deepEqual(strange, ['sent', 'true', 'wrong', 'wrong', 'wrong', 'wrong', 'sent', 'waits', 'over', 'waits', 'false']);
    assert.deepEqual([await linesOf(a), await linesOf(b)], before);
    assert.deepEqual(await emailsTo(STRANGE), []);
    assert.deepEqual(await told('bo@example.com', two), strange);
    assert.deepEqual(await emailsTo('bo@example.com'), ['sign-in-code', 'sign-in-waits']);
    // Of the strange address not even the words are kept.
    const all = await trying.directly<{ line: string }>('select s::text as line from sign_in s union all select t::text from sign_in_tries t union all select a::text from account a');
    assert.doesNotMatch(all.map(({ line }) => line).join('\n'), /nobody\.here/);
    // Even the code nobody was sent opens nothing.
    const browser = browserAt(one);
    await browser.asks('another.one@example.com');
    assert.equal((await browser.tries('code 1')).state, 'wrong');
  });
});

describe('who is signed in', () => {
  test('somebody with two companies chooses, sees that one alone, and can go over to the other. Each has its line', async () => {
    const { session, answer } = await browserAt(one).signsIn(ELI);
    assert.equal(answer.state, 'signed-in');
    const is = await one.signIn.read(session);
    assert.deepEqual([is?.company, is?.companies], [undefined, [a.id, b.id].sort()]);
    assert.notEqual((await linesOf(a))[0]?.[1], 'Eli Example', 'nothing is opened yet');
    assert.equal(await one.signIn.choose(session, a.id), true);
    assert.equal(await one.signIn.choose(session, a.id), true, 'chosen again, it is the same');
    assert.equal((await one.signIn.read(session))?.company, a.id);
    assert.equal(await two.signIn.choose(session, b.id), true);
    assert.equal((await one.signIn.read(session))?.company, b.id);
    for (const company of [a, b]) assert.deepEqual((await linesOf(company)).filter(([kind, who]) => kind === 'signed-in' && who === 'Eli Example').length, 1);
    assert.equal((await one.of(a.id).readEntry(is?.account ?? ''))?.id, BAKERY?.people[2]?.id);
    assert.equal((await one.of(b.id).readEntry(is?.account ?? ''))?.id, TRAVEL?.people[2]?.id);
  });

  test('nobody goes into a company that is not theirs, whichever key they name', async () => {
    const { session } = await browserAt(one).signsIn(AMINA);
    for (const key of [b.id, '00000000-0000-4000-8000-000000000000']) assert.equal(await one.signIn.choose(session, key), false);
    assert.equal(await one.signIn.choose(randomBytes(32), a.id), false);
    assert.equal((await one.signIn.read(session))?.company, a.id);
    // PostgreSQL holds it as well, also for a question that is wrong.
    await connected(trying.appAddress, async (client: Client) => {
      const [{ account }] = await trying.directly<{ account: string }>('select account from session') as [{ account: string }];
      await client.query("select set_config('madav.account', $1, false)", [account]);
      await assert.rejects(client.query('update session set company = $1', [b.id]), /violates foreign key/);
      for (const wrong of [`insert into account_company values ('${account}', '${b.id}')`, 'delete from account_company', `update account_company set company = '${b.id}'`]) {
        await assert.rejects(client.query(wrong), /Only an entry itself writes this|permission denied/);
      }
    });
  });

  test('signing in gives a new key, and the one before ends', async () => {
    const browser = browserAt(one);
    const first = await browser.signsIn(AMINA);
    await later(1.1);
    const second = await browser.signsIn(AMINA, { before: first.session });
    assert.equal(await one.signIn.read(first.session), undefined);
    assert.ok(await one.signIn.read(second.session));
  });

  test('signing out ends it in the other copy too, and leaves the other devices. Signing out everywhere ends all of them, in every company', async () => {
    const [phone, computer, tablet] = [await browserAt(one).signsIn(ELI), await browserAt(two).signsIn(ELI), await browserAt(two).signsIn(ELI)];
    const other = await browserAt(one).signsIn(AMINA);
    await one.signIn.choose(phone.session, a.id);
    await one.signIn.choose(computer.session, b.id);
    await one.signIn.out(phone.session);
    assert.equal(await two.signIn.read(phone.session), undefined);
    assert.ok(await one.signIn.read(computer.session));
    assert.deepEqual((await linesOf(a))[0], ['signed-out', 'Eli Example', null]);

    const last = await browserAt(one).signsIn(ELI);
    await one.signIn.choose(last.session, a.id);
    await one.signIn.outEverywhere(last.session);
    for (const { session } of [computer, tablet, last]) assert.equal(await two.signIn.read(session), undefined);
    for (const company of [a, b]) assert.deepEqual((await linesOf(company))[0], ['signed-out-everywhere', 'Eli Example', null]);
    assert.ok(await two.signIn.read(other.session), 'somebody else stays');
    // Nobody is signed in with these any more: nothing happens, and nothing is written.
    const lines = await linesOf(a);
    await one.signIn.out(last.session);
    await one.signIn.outEverywhere(last.session);
    assert.deepEqual(await linesOf(a), lines);
  });

  test('signing out everywhere ends a sign-in that goes over to another company at the same moment, and one for which none was chosen', async () => {
    for (let turn = 0; turn < 8; turn += 1) {
      const [here, moves, none] = [await browserAt(one).signsIn(ELI), await browserAt(two).signsIn(ELI), await browserAt(one).signsIn(ELI)];
      await one.signIn.choose(here.session, a.id);
      await one.signIn.choose(moves.session, a.id);
      await Promise.all([one.signIn.outEverywhere(here.session), two.signIn.choose(moves.session, b.id)]);
      for (const { session } of [here, moves, none]) assert.equal(await two.signIn.read(session), undefined, `turn ${turn}`);
      await later(20);
    }
    // Pressed where no company was chosen yet, it ends the others too.
    const [chosen, pressed] = [await browserAt(one).signsIn(ELI), await browserAt(one).signsIn(ELI)];
    await one.signIn.choose(chosen.session, b.id);
    await one.signIn.outEverywhere(pressed.session);
    for (const { session } of [chosen, pressed]) assert.equal(await two.signIn.read(session), undefined);
  });

  test('somebody who has left gets no code, and who is signed in as them is out in the same moment. Their other company stays', async () => {
    const chosen = await browserAt(one).signsIn(ELI);
    await one.signIn.choose(chosen.session, a.id);
    const other = await browserAt(one).signsIn(ELI);
    await one.signIn.choose(other.session, b.id);
    const bo = await browserAt(one).signsIn('bo@example.com');
    const waiting = browserAt(two);
    await later(1.1);
    await waiting.asks('bo@example.com');

    await two.of(a.id).endEntry(BAKERY?.people[2]?.id ?? '');
    await two.of(a.id).endEntry(BAKERY?.people[1]?.id ?? '');
    for (const { session } of [chosen, bo]) assert.equal(await one.signIn.read(session), undefined);
    assert.deepEqual((await one.signIn.read(other.session))?.companies, [b.id]);
    assert.equal(await one.signIn.choose(other.session, a.id), false);
    assert.equal((await waiting.tries('code 1')).state, 'wrong', 'a code from before they left');

    await forgetEmails();
    await later(20);
    assert.equal((await browserAt(one).asks('bo@example.com')).state, 'sent', 'the answer is the same');
    assert.deepEqual(await emailsTo('bo@example.com'), []);
    assert.equal((await browserAt(one).signsIn(ELI)).answer.state, 'signed-in');
    assert.deepEqual(await emailsTo(ELI), ['sign-in-code']);
    // The entry stays with its person, and the company of somebody else cannot end it.
    await assert.rejects(connected(trying.shapeAddress, async (client) => { await client.query("select set_config('madav.company', $1, false)", [a.id]); await client.query(`update entry set person = gen_random_uuid()`); }), /stays with its person/);
    await two.of(b.id).endEntry(BAKERY?.people[0]?.id ?? '');
    assert.equal((await browserAt(one).signsIn(AMINA)).answer.state, 'signed-in');
  });

  test('what has run out is taken out, and what still holds stays', async () => {
    const { session } = await browserAt(one).signsIn(AMINA);
    const browser = browserAt(one);
    await browser.asks(ELI);
    await browser.tries('wrong');
    await one.signIn.clean();
    const count = () => trying.directly('select (select count(*)::int from session) as sessions, (select count(*)::int from sign_in) as codes, (select count(*)::int from sign_in_tries) as tries, (select count(*)::int from sign_in_wrong) as wrong, (select count(*)::int from known_browser) as known');
    assert.deepEqual(await count(), [{ sessions: 1, codes: 1, tries: 2, wrong: 1, known: 1 }]);
    assert.ok(await one.signIn.read(session));
    await later(25 * 60);
    await one.signIn.clean();
    assert.deepEqual(await count(), [{ sessions: 1, codes: 0, tries: 0, wrong: 0, known: 1 }]);
    assert.equal(await one.signIn.read(session), undefined);
    // Nobody can list the sign-ins. Those of an account that have run out go when it signs in again.
    await browserAt(one).signsIn(AMINA);
    assert.deepEqual(await trying.directly('select count(*)::int as n from session'), [{ n: 1 }]);
    await later(400 * 24 * 60);
    await one.signIn.clean();
    assert.deepEqual(await count(), [{ sessions: 1, codes: 0, tries: 0, wrong: 0, known: 0 }]);
  });

  test('when the line of the log cannot be written, nobody is signed in, and the code still holds', async () => {
    const browser = browserAt(one);
    await browser.asks(AMINA);
    await trying.directly('revoke insert on log from madav_app');
    const session = randomBytes(32);
    try { await assert.rejects(browser.tries('code 1', { session }), /permission denied/); } finally { await trying.directly('grant insert on log to madav_app'); }
    assert.equal(await one.signIn.read(session), undefined);
    assert.equal((await browser.tries('code 1')).state, 'signed-in');
  });

  test('no question of the app lists who has an account, where they work or who is signed in: it sees the one that is named, for one transaction', async () => {
    const { session } = await browserAt(one).signsIn(AMINA);
    await browserAt(one).signsIn(ELI);
    const [amina] = await trying.directly<{ id: string }>(`select id from account where address = '${AMINA}'`);
    // The role of the app, and the owner of the tables as well.
    for (const address of [trying.appAddress, trying.shapeAddress]) await connected(address, async (client: Client) => {
      const all = async () => {
        const seen: Record<string, number | null> = {};
        for (const table of ['account', 'account_company', 'session']) seen[table] = (await client.query(`select * from ${table}`)).rowCount;
        return seen;
      };
      const named = async (what: string, value: string) => {
        await client.query('begin');
        await client.query('select set_config($1, $2, true)', [`madav.${what}`, value]);
        const seen = await all();
        await client.query('commit');
        return seen;
      };
      const nothing = { account: 0, account_company: 0, session: 0 };
      assert.deepEqual(await all(), nothing, 'nobody is named');
      assert.deepEqual(await named('company', a.id), nothing, 'a company sees none of it');
      assert.deepEqual(await named('account', amina?.id ?? ''), { account: 1, account_company: 1, session: 1 });
      assert.deepEqual(await named('address', ELI), { ...nothing, account: 1 });
      assert.deepEqual(await named('session', session.toString('hex')), { ...nothing, session: 1 });
      for (const what of ['account', 'address', 'session']) assert.deepEqual(await named(what, ''), nothing);
      assert.deepEqual(await all(), nothing, 'forgotten at the end');
      for (const sql of ['update session set until = now()', 'delete from session']) assert.equal((await client.query(sql)).rowCount, 0, sql);
    });
  });

  test('a company learns of nobody that they have an account, or work for another one', async () => {
    const records = one.of(b.id);
    const before = await records.readLog({ most: 20 });
    const known = { id: '20000000-0000-4000-8000-0000000000a1', name: 'Amina Example' };
    const fresh = { id: '20000000-0000-4000-8000-0000000000a2', name: 'Somebody New' };
    // Amina has an account and works for the other company. Somebody new has none. Nothing tells the two apart.
    assert.deepEqual([await records.letIn(known, AMINA), await records.letIn(fresh, 'somebody.new@example.com')], [undefined, undefined]);
    assert.deepEqual(await records.readLog({ most: 20 }), before);
    const entries = await trying.directly<Record<string, unknown>>(`select * from entry where company = '${b.id}' and name in ('Amina Example', 'Somebody New')`);
    assert.deepEqual(entries.map((entry) => Object.keys(entry).sort()), [0, 1].map(() => ['account', 'company', 'ended', 'name', 'person']));
    const [amina] = await trying.directly<{ id: string }>(`select id from account where address = '${AMINA}'`);
    assert.equal((await one.of(b.id).readEntry(amina?.id ?? ''))?.name, 'Amina Example');
    for (const { id } of [known, fresh]) await records.endEntry(id);
    // Her first company does not notice either, and she is still in there.
    assert.equal((await one.of(a.id).readEntry(amina?.id ?? ''))?.name, 'Amina Example');
    await trying.directly("delete from entry where name = 'Somebody New' or person = '20000000-0000-4000-8000-0000000000a1'; delete from account where address = 'somebody.new@example.com'");
  });

  test('the way in to a company and the entry of the company stand there together, or neither does', async () => {
    const pairs = () => trying.directly<{ is: string }>('select account || company::text as is from account_company order by 1');
    const entries = () => trying.directly<{ is: string }>('select account || company::text as is from entry where ended is null order by 1');
    assert.deepEqual(await pairs(), await entries());
    await one.of(a.id).endEntry(BAKERY?.people[1]?.id ?? '');
    assert.deepEqual(await pairs(), await entries());
    const columns = await trying.directly<{ name: string }>("select attname::text as name from pg_attribute where attrelid = 'account_company'::regclass and attnum > 0 and not attisdropped order by attnum");
    assert.deepEqual(columns.map(({ name }) => name), ['account', 'company'], 'two keys and nothing else');
    // When PostgreSQL cannot write the one, it keeps nothing of the other.
    await trying.directly('revoke insert on account_company from madav_app');
    try { await assert.rejects(one.of(a.id).letIn({ id: '20000000-0000-4000-8000-0000000000a3', name: 'Somebody Else' }, 'somebody.else@example.com'), /permission denied/); } finally { await trying.directly('grant insert on account_company to madav_app'); }
    assert.deepEqual(await trying.directly("select from account where address = 'somebody.else@example.com'"), []);
    assert.deepEqual(await pairs(), await entries());
  });
});
