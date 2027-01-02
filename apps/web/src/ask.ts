import { COMPANY_HEADER, FAULT_HEADER, GREETING_PATH, isFaultNumber, isGreetingAnswer, isOtherCompanyAnswer, type GreetingAnswer } from '@madav-hr-management-v1/shared';
import type { HeardFault } from './faults.ts';

/** How long the page waits before it tries again, and how long for one answer, in milliseconds. */
const PAUSE = 3000;
const PATIENCE = 10000;

/** What every question has to do with who is signed in: src/who.ts hands it in. */
interface Page {
  /** The key of the company this page shows now. The server does nothing for a page that shows another one than the sign-in is in. */
  shows(): string | undefined;
  /** The server says that nothing is there. It can mean that nobody is signed in any more. */
  notThere(): void;
  /** In another window the same person went over to another company. `changing`: somebody pressed something here, and it was not done. */
  elsewhere(changing: boolean): Promise<void>;
}
let page: Page = { shows: () => undefined, notThere: () => undefined, elsewhere: async () => undefined };
export function askAs(now: Page): void { page = now; }

/**
 * Asks the server once. It never fails: what went wrong goes to `heard`, and undefined comes back when there is no answer the page knows.
 * A door the server does not have is no fault by itself, and comes back as "not there".
 * Every question of the page goes this way, because it says with each which company the page shows.
 */
export async function askServer<T>(path: string, isAnswer: (value: unknown) => value is T, heard: (fault: HeardFault) => void, how: RequestInit = {}): Promise<T | 'not there' | undefined> {
  const shown = page.shows();
  const headers = new Headers(how.headers);
  if (shown !== undefined) headers.set(COMPANY_HEADER, shown);
  let response: Response;
  try { response = await fetch(path, { ...how, headers, signal: AbortSignal.timeout(PATIENCE) }); } catch {
    heard({ kind: 'server-away' });
    return undefined;
  }
  if (response.status === 404) { page.notThere(); return 'not there'; }
  const number = response.headers.get(FAULT_HEADER);
  if (isFaultNumber(number)) heard({ number });
  const answer: unknown = await response.json().catch(() => undefined);
  // Nothing was done. Before anybody hears of it, the page shows the other company, and begins anew with it.
  if (response.status === 409 && isOtherCompanyAnswer(answer)) { await page.elsewhere((how.method ?? 'GET') !== 'GET'); return 'not there'; }
  if (isAnswer(answer)) return answer;
  if (!isFaultNumber(number)) heard({ kind: 'answer-strange' });
  return undefined;
}

/** Asks once. Whatever goes wrong on the way, a person sees the same: it cannot be reached. */
export async function askGreeting(heard: (fault: HeardFault) => void = () => undefined): Promise<GreetingAnswer> {
  const answer = await askServer(GREETING_PATH, isGreetingAnswer, heard);
  if (answer === 'not there') heard({ kind: 'answer-strange' });
  return answer === undefined || answer === 'not there' ? { state: 'away' } : answer;
}

/** Shows each answer, and asks again until the greeting is there. Gives back how to stop it. */
export function askUntilGreeted(show: (answer: GreetingAnswer) => void, ask = askGreeting, pause = PAUSE): () => void {
  let stopped = false;
  let next: ReturnType<typeof setTimeout> | undefined;
  const turn = async () => {
    const answer = await ask();
    if (stopped) return;
    show(answer);
    if (answer.state === 'away') next = setTimeout(turn, pause);
  };
  void turn();
  return () => {
    stopped = true;
    clearTimeout(next);
  };
}
