import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { openRecords, startTryingRecords, type KeptCompany, type TryingRecords } from '@madav-hr-management-v1/records';
import { wording } from '@madav-hr-management-v1/shared';
import fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { startServer, type RunningServer } from '../src/server.ts';
import { companyOf, tryDoors, type Thing, type Try } from './doors.ts';

let folder: string;
let trying: TryingRecords;
let server: RunningServer;
let companies: [KeptCompany, KeptCompany];
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.mkdir(path.join(folder, 'assets'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  await fs.writeFile(path.join(folder, 'assets', 'page-1.css'), 'p {}');
  trying = await startTryingRecords();
  server = await startServer({ databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, watchPage: true }, { log: false, companyOf });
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

/** Asks for the page of a company as a person of `own`, or as nobody. */
const company = async (own: KeptCompany | undefined, id: string, headers: Record<string, string> = {}) => {
  const answer = await fetch(`${server.address}/api/companies/${id}`, { headers: { ...headers, ...(own && { 'test-person-of': own.id }) } });
  return [answer.status, await answer.json()] as const;
};
const NOTHING = { statusCode: 404, error: 'Not Found', message: 'This page does not exist.' };

test('every door the server has is tried from the wrong company, and all are shut', async (t) => {
  assert.ok(server.doors.length >= 7);
  const [a, b] = companies;
  for (const [own, other] of [[a, b], [b, a]] as const) {
    const { tried, wrong } = await tryDoors(server, trying, own, other);
    assert.deepEqual(wrong, []);
    assert.equal(tried.length, server.doors.length);
    t.diagnostic(`As somebody of ${own.name}, with the things of ${other.name}:`);
    for (const { door, says } of tried) t.diagnostic(`  ${door}: ${says}`);
  }
});

test('nobody is signed in: no door gives out anything of any company, and nothing in the question changes that', async () => {
  for (const one of companies) {
    assert.deepEqual((await tryDoors(server, trying, undefined, one)).wrong, []);
    assert.deepEqual(await company(undefined, one.id, { 'x-company': one.id, cookie: `company=${one.id}`, authorization: `Bearer ${one.name}` }), [404, NOTHING]);
  }
});

test('the own page is there, and all that is not there gets one and the same answer: "This page does not exist"', async () => {
  const [a, b] = companies;
  assert.deepEqual(await company(a, a.id), [200, { state: 'company', name: a.name }]);
  assert.equal(wording.notThere.title, NOTHING.message);
  const whole = async (where: string) => {
    const answer = await fetch(server.address + where, { headers: { 'test-person-of': a.id } });
    const { date, ...headers } = Object.fromEntries(answer.headers);
    return { status: answer.status, headers, text: await answer.text() };
  };
  const never = await whole('/api/no/such/address');
  assert.deepEqual(JSON.parse(never.text), NOTHING);
  for (const id of [b.id, '00000000-0000-4000-8000-000000000000', 'x', b.name, `${a.id}'--`]) assert.deepEqual(await whole(`/api/companies/${encodeURIComponent(id)}`), never, id);
  // Somebody who works for both goes over to the other one, and sees that one alone.
  assert.deepEqual([await company(b, b.id), await company(b, a.id)], [[200, { state: 'company', name: b.name }], [404, NOTHING]]);
});

test('both companies ask at the same time, many times: each gets its own page alone', async () => {
  const [a, b] = companies;
  const answers = await Promise.all(Array.from({ length: 400 }, async (_, i) => {
    const [own, asked] = [i % 2 ? a : b, i % 3 ? a : b];
    return [own === asked ? { state: 'company', name: own.name } : NOTHING, (await company(own, asked.id))[1]];
  }));
  for (const [right, is] of answers) assert.deepEqual(is, right);
});

test('the records are away: a stranger cannot tell what is there, and nobody signed in gets the usual "not there"', async () => {
  const [a, b] = companies;
  await trying.away();
  try {
    for (const id of [a.id, b.id, '00000000-0000-4000-8000-000000000000']) assert.deepEqual(await company(a, id), [503, { state: 'away' }]);
    assert.deepEqual(await company(undefined, b.id), [404, NOTHING]);
  } finally { await trying.back(); }
  assert.deepEqual(await company(a, a.id), [200, { state: 'company', name: a.name }]);
});

describe('the check of the doors is itself tried, with made-up doors to a made-up kind of thing', () => {
  // Lines of a table that exists here alone. The server of this test asks them past the front door, so that its doors can be wrong.
  const boxes = {
    make: async (records: TryingRecords, { id }: KeptCompany, word: string) => {
      const [made] = await records.directly<{ id: string }>(`insert into trying_box (company, words) values ('${id}', 'box ${word}') returning id`);
      return { key: made?.id ?? '', marks: [`box ${word}`] };
    },
  };
  const things: Record<string, Thing> = { company: { make: async (_, { id, name }) => ({ key: id, marks: [name] }) }, box: boxes };
  before(() => trying.directly('create table trying_box (company uuid not null references company (id), id uuid primary key default gen_random_uuid(), words text not null, unique (company, words))'));
  after(() => trying.directly('drop table trying_box'));

  type Asked = FastifyRequest<{ Params: Record<string, string>; Body: Record<string, string> | undefined }>;
  /** What the check says of one door that answers so. */
  async function said(door: string, answer: (request: Asked, reply: FastifyReply) => Promise<unknown>, how: Try | null = {}, kinds = things): Promise<string> {
    const [method = '', url = ''] = door.split(' ');
    const app = fastify({ exposeHeadRoutes: false });
    app.route({ method, url, handler: (request, reply) => answer(request as Asked, reply) });
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    try {
      const [a, b] = companies;
      return (await tryDoors({ address, doors: [door] }, trying, a, b, how ? { [door]: how } : {}, kinds)).wrong.join('\n');
    } finally { await app.close(); }
  }
  /** A box, looked for as it should be: within the company of the one who asks. */
  const boxOf = async (request: Asked, key = request.params.box ?? '') => (await trying.directly<{ words: string }>(`select words from trying_box where id = '${key}' and company = '${companyOf(request)}'`))[0];
  const gone = (reply: FastifyReply) => reply.code(404).send({});
  const right = async (request: Asked, reply: FastifyReply) => await boxOf(request) ?? gone(reply);

  test('a door that is right passes: for reading, for changing, for removing, with a key in what is sent, and with two keys', async () => {
    assert.equal(await said('GET /api/boxes/:box', right), '');
    assert.equal(await said('PUT /api/boxes/:box', async (request, reply) => {
      if (!await boxOf(request)) return gone(reply);
      await trying.directly(`update trying_box set words = 'changed ' || id where id = '${request.params.box}'`);
      return {};
    }), '');
    assert.equal(await said('DELETE /api/boxes/:box', async (request, reply) => (await trying.directly(`delete from trying_box where id = '${request.params.box}' and company = '${companyOf(request)}' returning id`)).length ? {} : gone(reply)), '');
    assert.equal(await said('POST /api/move', async (request, reply) => await boxOf(request, request.body?.into) ? {} : gone(reply), { keys: { into: 'box' }, body: ({ into }) => ({ into }) }), '');
    assert.equal(await said('GET /api/boxes/:box/beside/:second', async (request, reply) => await boxOf(request) && await boxOf(request, request.params.second) ? {} : gone(reply), { keys: { second: 'box' } }), '');
  });

  test('a door that stands open is found', async () => {
    const any = async (request: Asked) => (await trying.directly<{ words: string }>(`select words from trying_box where id = '${request.params.box}'`))[0];
    assert.match(await said('GET /api/boxes/:box', async (request, reply) => await any(request) ?? gone(reply)), /gives out what only the other company has: .*box [0-9a-f]{8}/);
    assert.match(await said('GET /api/boxes/:box', async (request, reply) => await any(request) && !await boxOf(request) ? reply.code(403).send({}) : right(request, reply)), /answers "403 .* for a thing of the other company, and "404 .* for one that never was/);
    assert.match(await said('GET /api/boxes/:box', async () => ({})), /answers with 200 where a stranger has to get 404/);
    assert.match(await said('PUT /api/boxes/:box', async (request, reply) => {
      await trying.directly(`update trying_box set words = 'changed ' || id where id = '${request.params.box}'`);
      return right(request, reply);
    }), /it changes something in the other company/);
    // The first key is looked at, and the second one is not.
    assert.match(await said('GET /api/boxes/:box/beside/:second', async (request, reply) => await boxOf(request) ? await trying.directly(`select words from trying_box where id = '${request.params.second}'`) : gone(reply), { keys: { second: 'box' } }), /gives out what only the other company has/);
    assert.match(await said('GET /api/all', async () => trying.directly('select words from trying_box'), { none: 'It is said to have nothing.' }), /gives out what only the other company has/);
    // A list, which has no key in its address: the ones of the own company alone.
    assert.equal(await said('GET /api/boxes', async (request) => trying.directly(`select words from trying_box where company = '${companyOf(request)}'`)), '');
    assert.match(await said('GET /api/boxes', async () => trying.directly('select id from trying_box')), /gives out what only the other company has/);
  });

  test('a door that was given no real thing of the other company is red, and never shut in silence', async () => {
    const nothing = /answers its own person with 404 for the same keys, so nothing real was tried/;
    assert.match(await said('GET /api/boxes/:box', right, { keys: { box: 'company' } }), nothing, 'the key of a company');
    assert.match(await said('GET /api/boxes/:box', right, {}, { ...things, box: { make: async () => ({ key: randomUUID(), marks: [] }) } }), nothing, 'the key of a thing that is not there');
    assert.match(await said('GET /api/boxes/:box', right, {}, { ...things, box: { make: (records, _company, word) => boxes.make(records, companies[0], word) } }), /gives out|where a stranger has to get 404/, 'the key of an own thing');
  });

  test('a door nobody has said how to try, one with a key that is said to have none, a kind nobody makes, and a door that is gone are red', async () => {
    assert.match(await said('GET /api/new', async () => ({}), null), /nobody has said how this door is tried/);
    assert.match(await said('GET /api/boxes/:box', right, { none: 'There is nothing.' }), /it has a key, so something of a company can be behind it/);
    assert.match(await said('GET /api/crates/:crate', async (_, reply) => gone(reply)), /nobody has said how a real crate is made/);
    const [a, b] = companies;
    assert.match((await tryDoors({ address: server.address, doors: [] }, trying, a, b, { 'GET /api/gone': {} })).wrong.join(), /the server does not have this door any more/);
  });
});
