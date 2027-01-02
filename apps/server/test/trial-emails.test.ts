import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import type { IncomingHttpHeaders } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type KeptCompany, type TryingRecords } from '@madav-hr-management-v1/records';
import type { TrialEmailsAnswer } from '@madav-hr-management-v1/shared';
import { readSettings } from '../src/index.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { companyOf } from './doors.ts';

let folder: string;
let trying: TryingRecords;
let open: RunningServer;
let shut: RunningServer;
let a: KeptCompany;
const bo = { id: '10000000-0000-4000-8000-000000000002', name: 'Bo Example' };
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  trying = await startTryingRecords();
  const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
  try { await shaping.shape(); } finally { await shaping.close(); }
  [a] = await trying.companies() as [KeptCompany];
  const settings = { databaseUrl: trying.appAddress, host: '127.0.0.1', port: 0, pageFolder: folder, logPage: true } as const;
  const around = { log: false, companyOf, personOf: (request: { headers: IncomingHttpHeaders }) => (companyOf(request) ? bo : undefined), ownerOf: () => 'amina@example.com' };
  open = await startServer({ ...settings, emailWay: 'trial', alarmEmail: 'alarms@example.com' }, around);
  shut = await startServer(settings, around);
});
after(async () => {
  await open?.close();
  await shut?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

type Emails = Extract<TrialEmailsAnswer, { state: 'emails' }>;
const ask = async (method = 'GET', at = open) => { const answer = await fetch(`${at.address}/api/emails`, { method }); return { status: answer.status, is: await answer.json() as Emails }; };
const keep = (months: number) => fetch(`${open.address}/api/log/keep`, { method: 'PUT', headers: { 'test-person-of': a.id, 'content-type': 'application/json' }, body: JSON.stringify({ months }) });
async function shows(is: (emails: Emails) => boolean): Promise<Emails> {
  for (let i = 0; i < 500; i += 1) { const { is: now } = await ask(); if (is(now)) return now; await wait(20); }
  return assert.fail('it never stood there');
}

test('a press asks for a test email, and it stands on the page within seconds, with its words, its look and to whom it went', async () => {
  assert.deepEqual(await ask(), { status: 200, is: { state: 'emails', emails: [], waiting: 0 } });
  const began = Date.now();
  assert.deepEqual(await ask('POST'), { status: 200, is: { state: 'asked' } });
  const { emails } = await shows((now) => now.emails[0]?.state === 'sent');
  assert.ok(Date.now() - began < 5000);
  assert.deepEqual([emails.length, emails[0]?.kind, emails[0]?.to, emails[0]?.content?.subject], [1, 'test', 'somebody@example.com', 'A test email']);
  assert.match(emails[0]?.content?.html ?? '', /cid:madav-logo/);
});

test('sending is switched off and on: what was asked for meanwhile waits, and goes out once', async () => {
  open.sending(false);
  await wait(1200);
  await ask('POST');
  await wait(1200);
  const { emails: [waits], waiting } = (await ask()).is;
  assert.deepEqual([waits?.state, waiting], ['waiting', 1]);
  open.sending(true);
  await shows((now) => now.waiting === 0);
  assert.deepEqual(await trying.directly('select tries from email_from_us order by asked desc limit 1'), [{ tries: 1 }]);
});

test('the log is made shorter: the owner of the company gets an email that says who did it. Longer, or taken back, nobody is told', async () => {
  const before = (await ask()).is.emails.length;
  assert.equal((await keep(12)).status, 200);
  const { emails: [email, ...more] } = await shows((now) => now.emails[0]?.kind === 'log-keep-shorter' && now.waiting === 0);
  assert.deepEqual([email?.to, more.length], ['amina@example.com', before]);
  assert.match(email?.content?.text ?? '', /Bo Example has changed .*: 1 year, where it was 2 years\./);
  for (const months of [24, 60]) assert.equal((await keep(months)).status, 200);
  await wait(200);
  assert.equal((await ask()).is.emails.length, before + 1);
});

test('no key of an email or of a company leaves the server with the page', async () => {
  const keys = (await trying.directly<{ id: string; company: string | null }>('select id, company from email_turn')).flatMap(({ id, company }) => [id, ...(company ? [company] : [])]);
  const said = JSON.stringify((await ask()).is);
  assert.ok(keys.length > 3 && keys.includes(a.id));
  for (const key of keys) assert.ok(!said.includes(key));
});

test('without the setting the page is not there, and nothing is asked for. The emails stay, and this copy sends none', async () => {
  const many = (await ask()).is.emails.length;
  for (const method of ['GET', 'POST']) assert.deepEqual(await ask(method, shut), { status: 404, is: { statusCode: 404, error: 'Not Found', message: 'This page does not exist.' } });
  assert.equal((await ask()).is.emails.length, many);
});

test('the records are away: the page is told, and nobody says of a test email that it stands there or not', async () => {
  await trying.away();
  try {
    assert.deepEqual([await ask(), await ask('POST')], [{ status: 503, is: { state: 'away' } }, { status: 503, is: { state: 'unknown' } }]);
  } finally { await trying.back(); }
});

test('the door takes no more than some test emails a minute', async () => {
  const answers = await Promise.all(Array.from({ length: 80 }, () => ask('POST').then(({ status }) => status)));
  assert.ok(answers.includes(429) && answers.filter((status) => status === 200).length <= 60);
});

test('in the trial version every email is a trial email, and the real app never goes over to that by itself', () => {
  const whole = { DATABASE_URL: 'postgres://a@b/c', SHAPE_DATABASE_URL: 'postgres://o@b/c', HOST: '-', PORT: '0', PAGE_FOLDER: '-' };
  const trial = readSettings({ ...whole, TRIAL: 'on' });
  assert.deepEqual([trial.emailWay, trial.alarmEmail], ['trial', 'alarms@example.com']);
  assert.deepEqual([readSettings(whole).emailWay, readSettings(whole).alarmEmail], [undefined, undefined]);
});

test('the trial version refuses to start with any other way of sending, and names the setting', async () => {
  let sent = 0;
  const other = { keepsKeys: 0, send: async () => { sent += 1; return 'taken' as const; } };
  const settings = { databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, trial: { people: [] } };
  await assert.rejects(startServer(settings, { log: false, way: other }).then((server) => server.close()), /TRIAL is "on", and EMAIL_WAY names another way/);
  assert.equal(sent, 0);
});

test('the settings: a way that is not known stops the start and never means another one, and so does an address that is none', () => {
  const whole = { DATABASE_URL: 'postgres://a@b/c', HOST: '-', PORT: '0', PAGE_FOLDER: '-' };
  assert.deepEqual([readSettings(whole).emailWay, readSettings(whole).alarmEmail, readSettings({ ...whole, EMAIL_WAY: ' ' }).emailWay], [undefined, undefined, undefined]);
  const both = readSettings({ ...whole, EMAIL_WAY: 'trial', ALARM_EMAIL: 'alarms@example.com' });
  assert.deepEqual([both.emailWay, both.alarmEmail], ['trial', 'alarms@example.com']);
  for (const wrong of ['on', 'Trial', 'smtp', 'constructor']) assert.throws(() => readSettings({ ...whole, EMAIL_WAY: wrong }), (fault: Error) => /EMAIL_WAY is not right/.test(fault.message));
  assert.throws(() => readSettings({ ...whole, ALARM_EMAIL: 'very-hidden' }), (fault: Error) => /ALARM_EMAIL is not right/.test(fault.message) && !fault.message.includes('very-hidden'));
});
