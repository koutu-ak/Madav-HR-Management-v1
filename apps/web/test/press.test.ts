// The one way to press something whose answer can get lost: what is said, and after which answers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { askServer } from '../src/ask.ts';
import { press } from '../src/press.ts';

const TIMES = { settles: 60, pause: 5 };
type Is = { state: string };
/** Presses, with this answer of the server, and with what it says holds afterwards, one after the other. The last one stays. */
async function pressed(answer: Is | 'not there' | undefined, now: (string | undefined)[] = [], goesOn?: () => boolean) {
  let doubts = 0;
  let asked = 0;
  const ask = (async () => answer) as unknown as typeof askServer;
  const began = Date.now();
  const came = await press({
    path: '/api/x', method: 'PUT', what: {}, isAnswer: (value): value is Is => value !== undefined, screen: 'parts', goesOn,
    look: async () => now[Math.min(asked++, now.length - 1)], isDone: (is) => is === 'new', doubt: () => { doubts += 1; },
  }, TIMES, ask);
  return { came: came && ('found' in came ? came.found : came.answer), doubts, asked, took: Date.now() - began };
}

test('what the server says is taken as it is, and nothing more is asked', async () => {
  for (const answer of [{ state: 'changed' }, { state: 'not-done' }, { state: 'away' }, 'not there'] as const) assert.deepEqual({ ...await pressed(answer), took: 0 }, { came: answer, doubts: 0, asked: 0, took: 0 });
});

test('no answer, or one that does not know it: the page asks, and says that it was done as soon as it is there', async () => {
  for (const answer of [undefined, { state: 'unknown' }]) {
    const { came, doubts, asked } = await pressed(answer, ['new']);
    assert.deepEqual([came, doubts, asked], ['done', 1, 1]);
  }
  // Nobody answers for a while, and the server was still at work.
  assert.deepEqual((({ came, asked }) => [came, asked])(await pressed(undefined, [undefined, undefined, 'old', 'new'])), ['done', 4]);
});

test('that it was not done is said only when a later answer is the same', async () => {
  const same = await pressed(undefined, ['old']);
  assert.ok(same.came === 'not done' && same.asked >= 2 && same.took >= TIMES.settles - 5, JSON.stringify(same));
  // Somebody else changed something meanwhile. Then it begins to wait anew.
  const moved = await pressed(undefined, ['old', 'other']);
  assert.ok(moved.came === 'not done' && moved.asked >= 3 && moved.took >= 2 * TIMES.settles - 10, JSON.stringify(moved));
});

test('a page that was left asks nothing more and says nothing', async () => {
  let turns = 0;
  assert.equal((await pressed(undefined, ['old'], () => (turns += 1) < 2)).came, undefined);
});
