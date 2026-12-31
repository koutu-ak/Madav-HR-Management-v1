import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import type { GreetingAnswer } from '@madav-hr-management-v1/shared';
import { askGreeting, askUntilGreeted } from '../src/ask.ts';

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
