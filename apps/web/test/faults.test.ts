import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { FAULT_HEADER, faultNumber, FAULTS_PATH, isGreetingAnswer, readToldFaults, TOLD } from '@madav-hr-management-v1/shared';
import { askGreeting, askServer } from '../src/ask.ts';
import { openTeller, type HeardFault } from '../src/faults.ts';

/** A server that keeps what it is told, and can be away. */
function stand() {
  const state = { status: 204, sent: [] as unknown[] };
  const send = (async (path: string, { body }: { body: string }) => {
    assert.equal(path, FAULTS_PATH);
    if (!state.status) throw new TypeError('fetch failed');
    if (state.status < 300) state.sent.push(JSON.parse(body));
    return new Response(null, { status: state.status });
  }) as unknown as typeof fetch;
  return { state, send, counts: () => state.sent.flatMap((one) => (one as { faults: { kind: string; count: number }[] }).faults.map(({ kind, count }) => [kind, count])) };
}

test('a fault gets its number at once, the first is sent at once, and those that follow go together', async () => {
  const { send, state, counts } = stand();
  const tell = openTeller(send, { next: 20, again: 20 });
  assert.equal(tell('screen-broken', 'home'), faultNumber('screen-broken', 'screen home'));
  for (let i = 0; i < 9; i += 1) tell('screen-broken', 'home');
  tell('page-broken', 'Amina Example');
  await wait(60);
  assert.deepEqual(counts(), [['screen-broken', 1], ['screen-broken', 9], ['page-broken', 1]]);
  assert.equal(state.sent.length, 2);
  for (const one of state.sent) assert.ok(readToldFaults(one), 'the server takes it');
  assert.doesNotMatch(JSON.stringify(state.sent), /Amina/);
});

test('while the server is away the faults wait, no more than it takes at once, and what it refuses is let go', async () => {
  const { send, state, counts } = stand();
  const tell = openTeller(send, { next: 5, again: 5 });
  for (const status of [0, 429, 503]) { state.status = status; tell('screen-broken', 'home'); await wait(15); }
  for (let i = 0; i < 2 * TOLD.count; i += 1) tell('page-broken', 'home');
  await wait(15);
  state.status = 204;
  await wait(30);
  assert.deepEqual(counts(), [['screen-broken', 3], ['page-broken', TOLD.count]]);
  state.status = 400;
  tell('screen-broken', 'home');
  await wait(15);
  state.status = 204;
  await wait(20);
  assert.equal(state.sent.length, 1);
});

test('a question that fails tells the number of the server, or what the page saw, and never both', async (t) => {
  const number = '482913';
  const cases: [() => Promise<Response>, HeardFault[]][] = [
    [async () => Response.json({ state: 'greeting', greeting: 'Hello.' }), []],
    [async () => Response.json({ state: 'away' }, { status: 503, headers: { [FAULT_HEADER]: number } }), [{ number }]],
    [async () => Response.json({ state: 'fault' }, { status: 500, headers: { [FAULT_HEADER]: number } }), [{ number }]],
    [async () => new Response('<h1>Amina Example</h1>', { status: 502, headers: { [FAULT_HEADER]: 'Amina Example' } }), [{ kind: 'answer-strange' }]],
    [async () => Response.json({ statusCode: 404 }, { status: 404 }), [{ kind: 'answer-strange' }]],
    [() => Promise.reject(new TypeError('fetch failed')), [{ kind: 'server-away' }]],
  ];
  for (const [answer, expected] of cases) {
    t.mock.method(globalThis, 'fetch', answer);
    const heard: HeardFault[] = [];
    await askGreeting((fault) => heard.push(fault));
    assert.deepEqual(heard, expected);
  }
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  assert.equal(await askServer('/api/watch', isGreetingAnswer, () => assert.fail('a door that is not there is no fault')), 'not there');
});
