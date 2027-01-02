import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type EmailList, type KeptCompany, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { letters, type EmailKind } from '@madav-hr-management-v1/shared';
import { emailOf, keepEmails, PLACES, TIMES, type Emails, type Times } from '../src/emails.ts';
import { NotTaken, trialWay, type EmailOut, type Way } from '../src/sending.ts';

let trying: TryingRecords;
let records: Records;
let other: Records;
let a: KeptCompany;
let b: KeptCompany;
before(async () => {
  trying = await startTryingRecords();
  const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
  try { await shaping.shape(); } finally { await shaping.close(); }
  [records, other] = [openRecords(trying.appAddress, { onLost: () => undefined }), openRecords(trying.appAddress, { onLost: () => undefined })];
  [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
});
after(async () => { await records?.close(); await other?.close(); await trying?.stop(); });
beforeEach(() => trying.directly('truncate email_turn, email, email_from_us'));

const QUICK: Times = { every: 20, limit: 300, hold: 1000, pauses: [50], day: 86_400_000, away: 50, slow: 100, end: 1000 };
const ADDRESS = 'amina.example@example.com';
const put = (to = ADDRESS, kind: EmailKind = 'alarm') => records.emails.putFromUs(emailOf(kind, to, letters.test(new Date())));
const kept = () => trying.directly<{ state: string; content: unknown; tries: number }>('select state, content, tries from email_from_us order by asked');

/** A service for emails that is made here. `answers` says what it does with the first email, the second, and so on; the last one holds for all others. */
function service(answers: ((email: EmailOut, signal: AbortSignal) => Promise<'taken' | 'no-such-address'>)[] = [async () => 'taken'], more: Partial<Way> = {}) {
  const came: EmailOut[] = [];
  const way: Way = { keepsKeys: 0, ...more, send: (email, signal) => { came.push(email); return (answers[came.length - 1] ?? answers.at(-1)!)(email, signal); } };
  return { way, came };
}
const taken = async () => 'taken' as const;
const refuses = async (): Promise<never> => { throw new NotTaken(`550 ${ADDRESS} is not taken now`); };

/** Sends with this way while `work` runs. Everything it says and notes is given back. */
async function sending(way: Way | undefined, work: (emails: Emails, notes: string[]) => Promise<void>, { times = {}, list = records.emails, alarmTo }: { times?: Partial<Times>; list?: EmailList; alarmTo?: string } = {}): Promise<string> {
  const said: string[] = [];
  const notes: string[] = [];
  const write = (line: string) => { said.push(line); };
  const emails = keepEmails(list, {
    way, alarmTo, log: { info: write, warn: write, error: write },
    faults: { note: (kind, place) => { notes.push(`${kind} ${place}`); return ''; }, report: (_fault, place) => { notes.push(`fault ${place}`); return ''; } },
  }, { ...QUICK, ...times });
  try { await work(emails, notes); } finally { await emails.stop(); }
  return [...said, ...notes].join('\n');
}
async function until(is: () => boolean | Promise<boolean>, what = 'it never came'): Promise<void> {
  for (let i = 0; i < 1000; i += 1) { if (await is()) return; await wait(10); }
  assert.fail(what);
}
const over = async () => (await kept()).every(({ state }) => state !== 'waiting');

test('an email goes out within seconds, with its key, its plain text, its look and the logo. Then what it said is gone', async () => {
  const { way, came } = service();
  await sending(way, async () => { await put(); await until(over); });
  const [email] = came;
  assert.match(email?.key ?? '', /^[0-9a-f-]{36}$/);
  assert.deepEqual([came.length, email?.to, email?.content.subject, email?.pictures[0]?.name], [1, ADDRESS, 'A test email', 'madav-logo']);
  assert.ok(email?.content.text && email.content.html);
  assert.deepEqual(await kept(), [{ state: 'sent', content: null, tries: 1 }]);
});

test('the sending is switched off: what is asked for waits, and goes out once when it is on again', async () => {
  const { way, came } = service();
  await sending(way, async (emails) => {
    emails.sending(false);
    await wait(60);
    await put();
    await wait(200);
    assert.deepEqual([came.length, (await kept())[0]?.state], [0, 'waiting']);
    emails.sending(true);
    await until(over);
    await wait(200);
    assert.equal(came.length, 1);
  });
});

test('no way is set: nothing goes out, the log says so, the emails are kept, and another copy with a way sends them later', async () => {
  await put();
  const said = await sending(undefined, () => wait(200));
  assert.match(said, /No way of sending emails is set, so none goes out\. They are kept on the list/);
  assert.equal((await kept())[0]?.state, 'waiting');
  const { way, came } = service();
  await sending(way, () => until(over));
  assert.equal(came.length, 1);
});

test('two copies of the app and a thousand emails: each goes out once, in turn, and the records answer quickly meanwhile', async (t) => {
  await trying.directly(`insert into email_from_us (kind, address, content) select 'alarm', 'person-' || i || '@example.com', '{"subject":"x","text":"x","html":"x"}' from generate_series(1, 1000) i`);
  const { way, came } = service([async () => { await wait(2); return 'taken'; }]);
  const slow: number[] = [];
  const began = Date.now();
  await sending(way, () => sending(way, async () => {
    await until(async () => {
      const at = performance.now();
      await records.reached();
      slow.push(performance.now() - at);
      return came.length >= 1000 && await over();
    });
  }, { list: other.emails }).then(() => undefined));
  assert.deepEqual([came.length, new Set(came.map(({ to }) => to)).size, new Set(came.map(({ key }) => key)).size], [1000, 1000, 1000]);
  slow.sort((x, y) => x - y);
  const most = slow[Math.floor(slow.length * 0.95)] ?? 0;
  t.diagnostic(`1000 emails in ${Date.now() - began} ms. Of ${slow.length} questions beside them 95 in 100 took under ${Math.ceil(most)} ms`);
  assert.ok(most < 250);
});

test('the service refuses: it is tried again with growing pauses, under the same key, and the same words', async () => {
  const { way, came } = service([refuses, refuses, taken]);
  const said = await sending(way, async () => { await put(ADDRESS, 'test'); await until(over); });
  assert.deepEqual([came.length, new Set(came.map(({ key, content }) => key + JSON.stringify(content))).size, (await kept())[0]?.state], [3, 1, 'sent']);
  assert.equal(said.match(/sending-failed emails/g)?.length, 2);
  for (let i = 1; i < TIMES.pauses.length; i += 1) assert.ok((TIMES.pauses[i] ?? 0) > (TIMES.pauses[i - 1] ?? 0));
  assert.ok(TIMES.hold > TIMES.limit + 20_000 && TIMES.day === 86_400_000);
});

test('it is tried for a day, the last time when the day is over. Then it is given up, its words are gone, and that is a fault', async () => {
  const { way, came } = service([refuses]);
  const said = await sending(way, async () => { await put(); await until(over); }, { times: { day: 400, pauses: [60, 120, 5000] } });
  assert.deepEqual(await kept(), [{ state: 'given-up', content: null, tries: came.length }]);
  // At once, after 60, after 120 more, and at the end of the day. On a slow machine one of them falls together with the next.
  assert.ok(came.length >= 3 && came.length <= 4, `tried ${came.length} times`);
  const [took] = await trying.directly<{ ms: number }>('select (extract(epoch from ended - first_try) * 1000)::float8 as ms from email_from_us');
  assert.ok((took?.ms ?? 0) >= 400, 'never given up before the day is over');
  assert.match(said, /email-given-up emails/);
});

test('a service that hangs holds nothing up for long: an alarm is tried again, and a test email is left alone', async () => {
  // It never answers, and does not listen to the signal either.
  const { way, came } = service([() => new Promise(() => undefined), () => new Promise(() => undefined), taken]);
  await put('first@example.com', 'test');
  await put('second@example.com');
  const said = await sending(way, () => until(over));
  assert.deepEqual(came.map(({ to }) => to).sort(), ['first@example.com', 'second@example.com', 'second@example.com']);
  assert.deepEqual((await kept()).map(({ state }) => state), ['in-doubt', 'sent']);
  assert.match(said, /email-in-doubt emails/);
});

test('more emails hang than can be on their way at once: those behind them go out all the same', async () => {
  const { way, came } = service([({ to }) => (to.startsWith('hangs') ? new Promise(() => undefined) : taken())]);
  for (let i = 0; i < 7; i += 1) await put(`hangs-${i}@example.com`, 'test');
  await put();
  await sending(way, () => until(over));
  assert.equal(came.length, 8);
  assert.deepEqual((await kept()).map(({ state }) => state), [...Array(7).fill('in-doubt'), 'sent']);
});

test('a service that knows the key is asked again in doubt, whatever the kind', async () => {
  const broken = async (): Promise<never> => { throw new Error('the line was cut'); };
  const { way, came } = service([broken, taken], { keepsKeys: Infinity });
  await sending(way, async () => { await put(ADDRESS, 'test'); await until(over); });
  assert.deepEqual([came.length, came[0]?.key === came[1]?.key, (await kept())[0]?.state], [2, true, 'sent']);
});

test('an address that does not exist is marked at once, and not tried again. It is no fault of the app', async () => {
  const { way, came } = service([async () => 'no-such-address']);
  const said = await sending(way, async () => { await put(); await until(over); await wait(150); });
  assert.deepEqual([came.length, (await kept())[0]?.state], [1, 'no-such-address']);
  assert.doesNotMatch(said, /emails$/m);
});

test('the service refuses later: the mark stands in the company of the email, and is read there', async () => {
  const mine = records.of(a.id);
  const person = { id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' };
  const { way, came } = service();
  await sending(way, async (emails) => {
    await mine.changeLogKeep(person, 12, (change) => emailOf('log-keep-shorter', ADDRESS, letters['log-keep-shorter']({ who: person.name, ...change })));
    await until(() => came.length === 1);
    await until(async () => (await records.emails.newest(1)).waiting === 0);
    assert.deepEqual(await mine.unreached([ADDRESS]), []);
    await emails.refusedLater(came[0]?.key ?? '');
    // One that never was changes nothing.
    await emails.refusedLater('00000000-0000-4000-8000-000000000000');
    assert.deepEqual((await mine.unreached([ADDRESS])).map(({ address }) => address), [ADDRESS]);
  });
});

test('the records go away right after an email went out: it is written down when they are back, and it goes out once', async () => {
  const { way, came } = service([async () => { await trying.away(); return 'taken'; }, taken]);
  await sending(way, async () => {
    await put();
    await until(() => came.length === 1);
    await wait(1200);   // longer than it was held
    await trying.back();
    await until(over);
    await wait(200);
  });
  assert.deepEqual([came.length, (await kept())[0]?.state], [1, 'sent']);
});

test('the records do not take how an email ended, and give the same one out again: it is known here, and not sent once more', async () => {
  const { way, came } = service();
  let refused = 0;
  // Everything works but writing down the end, and that for longer than the email is held.
  const list: EmailList = { ...records.emails, end: async (...given) => { if (refused < 8) { refused += 1; throw new Error('away'); } return records.emails.end(...given); } };
  await sending(way, async () => { await put(); await until(over); }, { list, times: { hold: 60, away: 100 } });
  assert.deepEqual([came.length, (await kept())[0]?.state], [1, 'sent']);
});

/** Puts many emails of one company there, all at once. */
const fill = (company: string, many: number, to: string) => trying.directly(`insert into email (company, kind, address, content) select '${company}', 'alarm', '${to}-' || i || '@example.com', '{"subject":"x","text":"x","html":"x"}' from generate_series(1, ${many}) i`);
/** How long one email of another company waits until the service has it, in milliseconds. */
async function waits(way: Way, came: EmailOut[], times: Partial<Times> = {}): Promise<number> {
  let took = 0;
  await sending(way, async () => {
    await until(() => came.length >= 5);
    await wait(150);   // whatever can stand in the way does now
    const began = Date.now();
    await fill(b.id, 1, 'other');
    await until(() => came.some(({ to }) => to.startsWith('other')));
    took = Date.now() - began;
  }, { times: { limit: 4000, hold: 60_000, end: 50, ...times } });
  return took;
}

test('one company has thousands of emails: one of another company does not wait behind them', async (t) => {
  await fill(a.id, 3000, 'many');
  const { way, came } = service([async () => { await wait(20); return 'taken'; }]);
  const took = await waits(way, came);
  t.diagnostic(`it waited ${took} ms behind 3000 that take 20 ms each`);
  assert.ok(took < 1500, String(took));
  assert.ok(came.length < 1500, 'the many were still on their way');
});

test('emails of one company hang, and then of two: one of another company goes out meanwhile', async (t) => {
  const { way, came } = service([({ to }) => (to.startsWith('hangs') ? new Promise(() => undefined) : taken())]);
  await fill(a.id, 20, 'hangs-a');
  for (let i = 0; i < 20; i += 1) await put(`hangs-us-${i}@example.com`);
  const took = await waits(way, came);
  t.diagnostic(`it waited ${took} ms behind 40 that hang for 4000 ms`);
  assert.ok(took < 1500, String(took));
  assert.equal(came.filter(({ to }) => to.startsWith('hangs-a')).length, PLACES.company, 'no company has more on its way');
});

test('no more are on their way than there are places, also when everything hangs', async () => {
  const { way, came } = service([() => new Promise(() => undefined)]);
  const made = await trying.directly<{ id: string }>("insert into company (name) select 'Hanging ' || i from generate_series(1, 8) i returning id");
  try {
    for (const { id } of made) await fill(id, 5, 'hangs');
    await sending(way, async () => { await until(() => came.length >= PLACES.all); await wait(400); }, { times: { limit: 4000, hold: 60_000, end: 50 } });
    assert.equal(came.length, PLACES.all);
  } finally {
    await trying.directly('truncate email_turn, email');
    await trying.directly("delete from company where name like 'Hanging %'");
  }
});

test('a service that takes each email and answers too late: an email that must arrive comes twice at most, and a test email once', async () => {
  // It delivers, and its answer never comes in time.
  const late = () => service([async () => { await wait(200); return 'taken'; }]);
  const one = late();
  await put('must@example.com');
  await put('once@example.com', 'test');
  const said = await sending(one.way, () => until(over), { times: { limit: 50, pauses: [20] } });
  assert.deepEqual(['must', 'once'].map((who) => one.came.filter(({ to }) => to.startsWith(who)).length), [2, 1]);
  assert.deepEqual((await kept()).map(({ state }) => state), ['in-doubt', 'in-doubt']);
  assert.equal(said.match(/email-in-doubt emails/g)?.length, 2);
});

test('the app comes back after the service has forgotten the key: a test email is left alone, and an alarm is sent once more at most', async () => {
  const KEYS = 400;
  const cut = async (): Promise<never> => { throw new Error('the line was cut'); };
  await put('must@example.com');
  await put('once@example.com', 'test');
  // Under the key it is tried as often as the pauses say.
  const before = service([cut], { keepsKeys: KEYS });
  await sending(before.way, () => until(() => before.came.length >= 6), { times: { limit: 20, pauses: [20], hold: 100 } });
  assert.deepEqual((await kept()).map(({ state }) => state), ['waiting', 'waiting']);
  await wait(KEYS);
  const later = service([cut], { keepsKeys: KEYS });
  await sending(later.way, () => until(over), { times: { limit: 20, pauses: [20], hold: 100 } });
  assert.deepEqual(later.came.map(({ to }) => to), ['must@example.com']);
  assert.deepEqual((await kept()).map(({ state }) => state), ['in-doubt', 'in-doubt']);
});

const alarm = { kind: 'app-down', place: 'records', since: new Date('2027-01-02T09:14:00Z') } as const;

test('an alarm becomes an email to the address of the setting, and to none without it', async () => {
  const { way, came } = service();
  await sending(way, async (emails) => { await emails.tellAlarm(alarm); await until(over); }, { alarmTo: 'alarms@example.com' });
  assert.deepEqual([came.length, came[0]?.to, came[0]?.content.subject], [1, 'alarms@example.com', 'Alarm: The app is down. Nobody can work.']);
  const said = await sending(way, async (emails) => { await emails.tellAlarm(alarm); });
  assert.match(said, /ALARM_EMAIL names no address/);
  assert.equal(came.length, 1);
});

test('the records are away: an alarm goes out without the list, from every copy, and all of them carry one key', async () => {
  const { way, came } = service([refuses, taken], { keepsKeys: Infinity });
  await trying.away();
  try {
    await sending(way, (one) => sending(way, async (two) => {
      await Promise.all([one.tellAlarm(alarm), two.tellAlarm({ ...alarm, since: new Date(alarm.since.getTime() + 9000) })]);
    }, { alarmTo: 'alarms@example.com' }).then(() => undefined), { alarmTo: 'alarms@example.com' });
  } finally { await trying.back(); }
  assert.deepEqual([came.length, new Set(came.map(({ key }) => key)).size], [3, 1]);   // one of the two was refused first
});

test('the records are away for long: as soon as they are back the alarm stands on the list, whatever pause the service has', async () => {
  const { way, came } = service([refuses, taken]);
  await trying.away();
  await sending(way, async (emails) => {
    const told = emails.tellAlarm(alarm);
    await until(() => came.length === 1);
    await wait(300);
    await trying.back();
    const began = Date.now();
    await told;
    await until(async () => came.length === 2 && await over());
    assert.ok(Date.now() - began < 5000);
  }, { alarmTo: 'alarms@example.com', times: { pauses: [60_000] } });
  assert.deepEqual([came.length, (await kept()).map(({ state }) => state)], [2, ['sent']]);
});

test('the records are away, and the service takes the alarm and answers too late: it comes twice at most', async () => {
  const { way, came } = service([async () => { await wait(200); return 'taken'; }]);
  await trying.away();
  let said = '';
  try { said = await sending(way, async (emails) => { await emails.tellAlarm(alarm); }, { alarmTo: 'alarms@example.com', times: { limit: 50 } }); } finally { await trying.back(); }
  assert.equal(came.length, 2);
  assert.match(said, /email-in-doubt emails/);
});

test('in the trial nothing goes past the list: an alarm of all copies waits until the records are back, and then stands there once', async () => {
  await trying.away();
  await sending(trialWay, (one) => sending(trialWay, async (two) => {
    const told = Promise.all([one.tellAlarm(alarm), two.tellAlarm({ ...alarm, since: new Date(alarm.since.getTime() + 9000) })]);
    await wait(300);
    await trying.back();
    await told;
    await until(over);
  }, { alarmTo: 'alarms@example.com', list: other.emails }).then(() => undefined), { alarmTo: 'alarms@example.com' });
  const found = await kept();
  assert.deepEqual([found.length, found[0]?.state, found[0]?.content !== null], [1, 'sent', true]);
});

test('neither an address nor a word of an email, nor what a service says, stands in the log or in a note, and no key of a company', async () => {
  const { way } = service([refuses, async () => { throw new Error(`${ADDRESS}: 84250`); }, async () => 'no-such-address']);
  await records.of(a.id).changeLogKeep({ id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' }, 60);
  await records.of(a.id).changeLogKeep({ id: '10000000-0000-4000-8000-000000000001', name: 'Amina Example' }, 6, () => emailOf('log-keep-shorter', ADDRESS, letters.test(new Date())));
  const said = await sending(way, async () => { await put(); await until(async () => (await records.emails.newest(1)).waiting === 0); }, { alarmTo: ADDRESS });
  assert.match(said, /sending-failed/);
  assert.doesNotMatch(said, /example|84250|test email/i);
  assert.ok(!said.includes(a.id));
});
