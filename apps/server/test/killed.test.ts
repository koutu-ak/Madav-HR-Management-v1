// The app is killed hard at every point of sending an email. Another copy takes over, and a made-up service counts what it has delivered.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { openRecords, startTryingRecords, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { letters, type EmailKind } from '@madav-hr-management-v1/shared';
import { emailOf, keepEmails, TIMES } from '../src/emails.ts';
import type { Way } from '../src/sending.ts';

/** Where the app dies. "sent": the service has the email, and the app never hears of it. */
const POINTS = ['before take', 'after take', 'before begin', 'after begin', 'before send', 'sent', 'after send', 'before end', 'after end'] as const;
type Point = (typeof POINTS)[number];
const HOLD = 700;
const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };

const src = new URL('../src/', import.meta.url).href;
/** A copy of the app that sends, and ends itself at one point without a word, as when the power goes. */
const program = (records: string, service: string, knowsKeys: boolean, at: Point) => `
  import { openRecords } from '@madav-hr-management-v1/records';
  import { keepEmails, TIMES } from '${src}emails.ts';
  const die = (point) => { if (point === ${JSON.stringify(at)}) process.kill(process.pid, 'SIGKILL'); };
  const { emails } = openRecords(${JSON.stringify(records)}, { onLost() {} });
  const list = { ...emails };
  for (const name of ['take', 'begin', 'end']) list[name] = async (...given) => {
    if (name === 'take') { const found = await emails.newest(1); if (!found.waiting) return undefined; }
    die('before ' + name);
    const answer = await emails[name](...given);
    die('after ' + name);
    return answer;
  };
  const way = { keepsKeys: ${knowsKeys ? 'Infinity' : 0}, async send({ key }) {
    die('before send');
    await fetch(${JSON.stringify(service)}, { method: 'POST', body: key, headers: { 'x-die': ${JSON.stringify(at)} === 'sent' ? String(process.pid) : '' } });
    die('after send');
    return 'taken';
  } };
  keepEmails(list, { way, faults: { note() {}, report() {} }, log: { info() {}, warn() {}, error() {} } }, { ...TIMES, every: 10, hold: ${HOLD} });
  setInterval(() => undefined, 1000);`;

interface Case { what: string; kind: EmailKind; knowsKeys: boolean; /** How often a person gets it, where the app died after the service had it. */ twice: number; /** And where it began, and nobody knows. */ never: number }
const cases: Case[] = [
  { what: 'a service that knows the key: once, wherever it dies', kind: 'test', knowsKeys: true, twice: 1, never: 1 },
  { what: 'one that does not, and an email that must arrive: never lost, and at worst twice', kind: 'alarm', knowsKeys: false, twice: 2, never: 1 },
  { what: 'one that does not, and an email that must not come twice: at worst never', kind: 'test', knowsKeys: false, twice: 1, never: 0 },
];

// Three records at once, and in each of them one point after the other.
describe('the app is killed hard at every point of sending', { concurrency: 3, timeout: 120_000 }, () => {
  for (const { what, kind, knowsKeys, twice, never } of cases) describe(what, { concurrency: 1 }, () => {
    let trying: TryingRecords;
    let records: Records;
    let server: http.Server;
    let address = '';
    let delivered: string[] = [];
    before(async () => {
      trying = await startTryingRecords();
      const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
      try { await shaping.shape(); } finally { await shaping.close(); }
      records = openRecords(trying.appAddress, { onLost: () => undefined });
      server = http.createServer(async (request, answer) => {
        let key = '';
        for await (const part of request) key += String(part);
        if (!knowsKeys || !delivered.includes(key)) delivered.push(key);
        const pid = Number(request.headers['x-die']);
        if (pid) process.kill(pid, 'SIGKILL');
        answer.end();
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    after(async () => { server?.close(); await records?.close(); await trying?.stop(); });

    for (const at of POINTS) test(at, async () => {
      delivered = [];
      await trying.directly('truncate email_turn, email_from_us');
      await records.emails.putFromUs(emailOf(kind, 'somebody@example.com', letters.test(new Date())));
      const first = spawn(process.execPath, ['--input-type=module', '-e', program(trying.appAddress, address, knowsKeys, at)], { cwd: new URL('..', import.meta.url), stdio: ['ignore', 'ignore', 'inherit'] });
      const [, signal] = await once(first, 'close');
      assert.equal(signal, 'SIGKILL', 'it died at that point, and nowhere else');

      const way: Way = { keepsKeys: knowsKeys ? Infinity : 0, async send({ key }) { await (await fetch(address, { method: 'POST', body: key })).text(); return 'taken'; } };
      const second = keepEmails(records.emails, { way, log: quiet, faults: { note: () => '', report: () => '' } }, { ...TIMES, every: 10, hold: HOLD });
      try {
        for (let i = 0; i < 1000 && (await records.emails.newest(1)).waiting; i += 1) await wait(10);
        await wait(50);
      } finally { await second.stop(); }
      const [is] = await trying.directly<{ state: string; content: unknown }>('select state, content from email_from_us');
      // Until it has begun, and once its end is written down, nothing is in doubt.
      const sure = ['before take', 'after take', 'before begin', 'after end'].includes(at);
      const had = ['sent', 'after send', 'before end'].includes(at);
      assert.equal(delivered.length, sure ? 1 : had ? twice : never);
      assert.deepEqual(is, { state: sure || knowsKeys || kind === 'alarm' ? 'sent' : 'in-doubt', content: null });
      assert.deepEqual(await trying.directly('select * from email_turn'), []);
    });
  });
});
