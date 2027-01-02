import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type EmailList, type KeptCompany, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { letters, type EmailKind } from '@madav-hr-management-v1/shared';
import { emailOf, keepEmails, TIMES, type Emails, type Times } from '../src/emails.ts';
import { NotTaken, trialWay, type EmailOut, type Way } from '../src/sending.ts';

let trying: TryingRecords;
let records: Records;
let other: Records;
let a: KeptCompany;
before(async () => {
  trying = await startTryingRecords();
  const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
  try { await shaping.shape(); } finally { await shaping.close(); }
  [records, other] = [openRecords(trying.appAddress, { onLost: () => undefined }), openRecords(trying.appAddress, { onLost: () => undefined })];
  [a] = await trying.companies() as [KeptCompany];
});
after(async () => { await records?.close(); await other?.close(); await trying?.stop(); });
beforeEach(() => trying.directly('delete from email_turn; delete from email; delete from email_from_us'));

const QUICK: Times = { every: 20, limit: 300, hold: 1000, pauses: [50], day: 86_400_000, away: 50, end: 1000 };
const ADDRESS = 'amina.example@example.com';
const put = (to = ADDRESS, kind: EmailKind = 'alarm') => records.emails.putFromUs(emailOf(kind, to, letters.test(new Date())));
const kept = () => trying.directly<{ state: string; content: unknown; tries: number }>('select state, content, tries from email_from_us order by asked');

/** A service for emails that is made here. `answers` says what it does with the first email, the second, and so on; the last one holds for all others. */
function service(answers: ((email: EmailOut, signal: AbortSignal) => Promise<'taken' | 'no-such-address'>)[] = [async () => 'taken'], more: Partial<Way> = {}) {
  const came: EmailOut[] = [];
  const way: Way = { knowsKeys: false, ...more, send: (email, signal) => { came.push(email); return (answers[came.length - 1] ?? answers.at(-1)!)(email, signal); } };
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
  const { way, came } = service([broken, taken], { knowsKeys: true });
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
  const { way, came } = service([refuses, taken], { knowsKeys: true });
  await trying.away();
  try {
    await sending(way, (one) => sending(way, async (two) => {
      await Promise.all([one.tellAlarm(alarm), two.tellAlarm({ ...alarm, since: new Date(alarm.since.getTime() + 9000) })]);
    }, { alarmTo: 'alarms@example.com' }).then(() => undefined), { alarmTo: 'alarms@example.com' });
  } finally { await trying.back(); }
  assert.deepEqual([came.length, new Set(came.map(({ key }) => key)).size], [3, 1]);   // one of the two was refused first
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
