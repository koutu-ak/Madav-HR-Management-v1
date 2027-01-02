// A press that changes something, and what came of it. When its answer is lost on the way, the page asks what holds, and says it: docs/reference/log.md.
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';

/** So long the server can still be at work on a change whose answer was lost. Only what it says after that says that nothing was done. In milliseconds. */
export const SETTLES = 5000;
/** Before it asks again while nobody answers. */
const PAUSE = 3000;

export interface Press<A, S> {
  path: string;
  method: 'POST' | 'PUT';
  what: object;
  isAnswer: (value: unknown) => value is A;
  /** The name of the screen, for a fault. */
  screen: string;
  /** Asks what holds now. Undefined: nobody answers, and it is asked again. */
  look: () => Promise<S | undefined>;
  /** Whether what was pressed is there, in what holds now. */
  isDone: (now: S) => boolean;
  /** No answer came, and the page begins to ask. */
  doubt?: () => void;
  /** Whether the page is still there. */
  goesOn?: () => boolean;
}
/** `answer`: the server has said it. `found`: its answer was lost, and the page has asked since. `number`: that of the fault, which can be empty. Undefined: the page was left meanwhile. */
export type Pressed<A> = { answer: A | 'not there'; number?: string } | { found: 'done' | 'not done'; number?: string } | undefined;

const wait = (time: number) => new Promise<void>((go) => { setTimeout(go, time); });

/**
 * The one way to press something whose answer can get lost. Only the server can say that nothing was done. Without its word, or when it does not know it itself ("unknown"), the page asks.
 * What was pressed is there: it was done. It is not there: that is said only when another answer, a while later, is the same, because the server can still have been at work.
 */
export async function press<A extends { state: string }, S>({ path, method, what, isAnswer, screen, look, isDone, doubt, goesOn = () => true }: Press<A, S>, times = { settles: SETTLES, pause: PAUSE }, ask = askServer): Promise<Pressed<A>> {
  let number: string | undefined;
  const answer = await ask(path, isAnswer, (fault) => { number = numberOf(fault, screen); }, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });
  if (!goesOn()) return undefined;
  if (answer === 'not there' || (answer !== undefined && answer.state !== 'unknown')) return { answer, number };
  doubt?.();
  let heard: { is: string; since: number } | undefined;
  for (;;) {
    const now = await look();
    if (!goesOn()) return undefined;
    if (now === undefined) { await wait(times.pause); continue; }
    if (isDone(now)) return { found: 'done', number };
    const is = JSON.stringify(now);
    if (heard?.is !== is) heard = { is, since: Date.now() };
    const left = heard.since + times.settles - Date.now();
    if (left <= 0) return { found: 'not done', number };
    await wait(left);
  }
}
