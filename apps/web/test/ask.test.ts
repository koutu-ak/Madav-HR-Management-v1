import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { GreetingAnswer } from '@madav-hr-management-v1/shared';
import { askGreeting, askUntilGreeted } from '../src/ask.ts';
import fs from 'node:fs/promises';
import { COMPANY_HEADER, isGreetingAnswer, PERSON_HEADER } from '@madav-hr-management-v1/shared';
import { askAs, askServer } from '../src/ask.ts';

const away: GreetingAnswer = { state: 'away' };
const hello: GreetingAnswer = { state: 'greeting', greeting: 'Hello.' };

test('the page asks again by itself until the greeting is there, and then rests', async () => {
  const answers = [away, away, hello, hello];
  const shown: GreetingAnswer[] = [];
  askUntilGreeted((answer) => shown.push(answer), async () => answers.shift() ?? away, 5);
  await wait(100);
  assert.deepEqual(shown, [away, away, hello]);
});

test('a page that is closed asks no more', async () => {
  let asked = 0;
  const stop = askUntilGreeted(() => undefined, async () => { asked += 1; return away; }, 5);
  await wait(20);
  stop();
  const before = asked;
  await wait(50);
  assert.ok(before > 0);
  assert.equal(asked, before);
});

test('no answer, a broken one and a strange one all mean: it cannot be reached', async (t) => {
  const answers: (() => Promise<Response>)[] = [
    () => Promise.reject(new TypeError('fetch failed')),
    async () => new Response('<h1>Bad gateway</h1>', { status: 502 }),
    async () => Response.json({ greeting: 'Hello.' }),
    async () => Response.json(away, { status: 503 }),
  ];
  for (const answer of answers) {
    t.mock.method(globalThis, 'fetch', answer);
    assert.deepEqual(await askGreeting(), away);
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(hello));
  assert.deepEqual(await askGreeting(), hello);
});

test('every question says which company the page shows and for whom it was made, and no page asks the server in another way', async (t) => {
  const asked: (string | null)[][] = [];
  const told: string[] = [];
  let shown: { company?: string; person?: string } = {};
  askAs({ shows: () => shown, notThere: () => { told.push('not there'); }, elsewhere: async (changing) => { told.push(changing ? 'not done' : 'elsewhere'); } });
  t.after(() => askAs({ shows: () => ({}), notThere: () => undefined, elsewhere: async () => undefined }));
  let answer = () => Response.json(hello);
  t.mock.method(globalThis, 'fetch', async (_: string, how: RequestInit) => { asked.push([COMPANY_HEADER, PERSON_HEADER].map((name) => new Headers(how.headers).get(name))); return answer(); });
  const ask = (how?: RequestInit) => askServer('/api/x', isGreetingAnswer, () => { told.push('a fault'); }, how);
  await ask();
  shown = { company: 'a company', person: 'somebody' };
  assert.deepEqual(await ask({ method: 'PUT', headers: { 'content-type': 'application/json' } }), hello);
  assert.deepEqual(asked, [[null, null], ['a company', 'somebody']]);
  answer = () => Response.json({ state: 'other-company' }, { status: 409 });
  assert.deepEqual([await ask(), await ask({ method: 'PUT' })], ['not there', 'not there']);
  answer = () => Response.json({ state: 'other-person' }, { status: 409 });
  assert.equal(await ask({ method: 'POST' }), 'not there');
  answer = () => Response.json({}, { status: 404 });
  assert.equal(await ask(), 'not there');
  assert.deepEqual(told, ['elsewhere', 'not done', 'not done', 'not there']);

  const src = new URL('../src/', import.meta.url);
  for (const file of (await fs.readdir(src)).filter((name) => /\.tsx?$/.test(name) && name !== 'ask.ts')) {
    // What the page tells of its own faults goes to a door that is open to everybody, and is done for nobody.
    const text = (await fs.readFile(new URL(file, src), 'utf8')).replace(file === 'faults.ts' ? 'fetch(...what)' : '', '');
    assert.doesNotMatch(text, /\bfetch\(|XMLHttpRequest|sendBeacon/, file);
  }
});
