import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { openRecords, startTryingRecords, type KeptCompany, type TryingRecords } from '@madav-hr-management-v1/records';
import { wording } from '@madav-hr-management-v1/shared';
import fastify from 'fastify';
import { startServer, type RunningServer } from '../src/server.ts';
import { TRIES, tryDoors } from './doors.ts';

let folder: string;
let trying: TryingRecords;
let server: RunningServer;
let companies: [KeptCompany, KeptCompany];
/** The company of whoever asks, as a sign-in will hand it in. */
let signedIn: string | undefined;

const start = (more = {}) => startServer({ databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, watchPage: true, ...more }, { log: false, companyOf: () => signedIn });
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.mkdir(path.join(folder, 'assets'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  await fs.writeFile(path.join(folder, 'assets', 'page-1.css'), 'p {}');
  trying = await startTryingRecords();
  server = await start();
  // A greeting is there too, so that every door gives its whole answer.
  const records = openRecords(trying.shapeAddress, { onLost: () => undefined });
  try { await records.shape(); await records.addFirstGreeting('Hello.'); } finally { await records.close(); }
  companies = await trying.companies() as typeof companies;
});
after(async () => {
  await server?.close();
  await trying?.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

const company = async (id: string, headers: Record<string, string> = {}) => {
  const answer = await fetch(`${server.address}/api/companies/${id}`, { headers });
  return [answer.status, await answer.json()] as const;
};
const NOTHING = { statusCode: 404, error: 'Not Found', message: 'This page does not exist.' };

test('every door the server has is tried from the wrong company, and all are shut', async (t) => {
  assert.ok(server.doors.length >= 7);
  for (const [own, other] of [companies, companies.toReversed()] as const) {
    if (!own || !other) throw new Error('Two companies are needed.');
    signedIn = own.id;
    const { tried, wrong } = await tryDoors(server, { company: other.id }, [other.id, other.name]);
    assert.deepEqual(wrong, []);
    assert.equal(tried.length, server.doors.length);
    t.diagnostic(`As somebody of ${own.name}, with the keys of ${other.name}:`);
    for (const { door, says } of tried) t.diagnostic(`  ${door}: ${says}`);
  }
});

test('nobody is signed in: no door gives out anything of any company, and nothing in the question changes that', async () => {
  signedIn = undefined;
  for (const { id, name } of companies) {
    const { wrong } = await tryDoors(server, { company: id }, companies.flatMap((one) => [one.id, one.name]));
    assert.deepEqual(wrong, []);
    assert.deepEqual(await company(id, { 'x-company': id, cookie: `company=${id}`, authorization: `Bearer ${name}` }), [404, NOTHING]);
  }
});

test('the own page is there, and all that is not there gets one and the same answer: "This page does not exist"', async () => {
  const [a, b] = companies;
  signedIn = a.id;
  assert.deepEqual(await company(a.id), [200, { state: 'company', name: a.name }]);
  assert.equal(wording.notThere.title, NOTHING.message);
  const whole = async (where: string) => {
    const answer = await fetch(server.address + where);
    const { date, ...headers } = Object.fromEntries(answer.headers);
    return { status: answer.status, headers, text: await answer.text() };
  };
  const never = await whole('/api/no/such/address');
  assert.deepEqual(JSON.parse(never.text), NOTHING);
  for (const id of [b.id, '00000000-0000-4000-8000-000000000000', 'x', b.name, `${a.id}'--`]) assert.deepEqual(await whole(`/api/companies/${encodeURIComponent(id)}`), never, id);
  // Somebody who works for both goes over to the other one, and sees that one alone.
  signedIn = b.id;
  assert.deepEqual([await company(b.id), await company(a.id)], [[200, { state: 'company', name: b.name }], [404, NOTHING]]);
});

test('both companies ask at the same time, many times: each gets its own page alone', async () => {
  const [a, b] = companies;
  const both = await startServer({ databaseUrl: trying.appAddress, host: '127.0.0.1', port: 0, pageFolder: folder }, { log: false, companyOf: ({ headers }) => headers['test-person-of']?.toString() });
  try {
    const answers = await Promise.all(Array.from({ length: 400 }, async (_, i) => {
      const [own, asked] = [i % 2 ? a : b, i % 3 ? a : b];
      const answer = await fetch(`${both.address}/api/companies/${asked.id}`, { headers: { 'test-person-of': own.id } });
      return [own === asked ? { state: 'company', name: own.name } : NOTHING, await answer.json()];
    }));
    for (const [right, is] of answers) assert.deepEqual(is, right);
  } finally { await both.close(); }
});

test('the records are away: a stranger cannot tell what is there, and nobody signed in gets the usual "not there"', async () => {
  const [a, b] = companies;
  await trying.away();
  try {
    signedIn = a.id;
    for (const id of [a.id, b.id, '00000000-0000-4000-8000-000000000000']) assert.deepEqual(await company(id), [503, { state: 'away' }]);
    signedIn = undefined;
    assert.deepEqual(await company(b.id), [404, NOTHING]);
  } finally { await trying.back(); }
  signedIn = a.id;
  assert.deepEqual(await company(a.id), [200, { state: 'company', name: a.name }]);
});

test('the check finds a door that stands open, one nobody has said how to try, and one that is gone', async () => {
  const [, b] = companies;
  const doors: string[] = [];
  const app = fastify();
  app.addHook('onRoute', ({ method, url }) => { if (method !== 'HEAD') doors.push(`${String(method)} ${url}`); });
  app.get('/api/open/:company', async (request) => ({ name: b.name, id: (request.params as { company: string }).company }));
  app.get('/api/told/:company', async (request, reply) => reply.code((request.params as { company: string }).company === b.id ? 403 : 404).send({}));
  app.get('/api/quiet/:company', async () => ({}));
  app.get('/api/new', async () => ({}));
  app.get('/api/half/:company/:person', async () => ({}));
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  try {
    const keys = ({ company: id }: { company: string }) => ({ company: id });
    const { wrong } = await tryDoors({ address, doors }, { company: b.id }, [b.id, b.name], {
      'GET /api/open/:company': { keys }, 'GET /api/told/:company': { keys }, 'GET /api/quiet/:company': { keys }, 'GET /api/half/:company/:person': { keys }, 'GET /api/gone': { none: 'It was here once.' },
    });
    const said = wrong.join('\n');
    assert.match(said, new RegExp(`^GET /api/open/:company: it gives out what only the other company has: ${b.id}, ${b.name}`, 'm'));
    assert.match(said, /^GET \/api\/told\/:company: it answers "403 .* for a thing of the other company, and "404 .* for one that never was/m);
    assert.match(said, /^GET \/api\/quiet\/:company: it answers with 200 where a stranger has to get 404/m);
    assert.match(said, /^GET \/api\/new: nobody has said how this door is tried/m);
    assert.match(said, /^GET \/api\/half\/:company\/:person: nobody has said which key stands for person/m);
    assert.match(said, /^GET \/api\/gone: the server does not have this door any more/m);
  } finally { await app.close(); }
});

test('every door that has a key in its address is tried with the key of the other company', () => {
  for (const [door, how] of Object.entries(TRIES)) if (door.includes(':')) assert.ok(how.keys && !how.none, door);
});
