import { GREETING_PATH, isGreetingAnswer, type GreetingAnswer } from '@madav-hr-management-v1/shared';

/** How long the page waits before it tries again, and how long for one answer, in milliseconds. */
const PAUSE = 3000;
const PATIENCE = 10000;

/** Asks once. Whatever goes wrong on the way, a person sees the same: it cannot be reached. */
export async function askGreeting(): Promise<GreetingAnswer> {
  try {
    const response = await fetch(GREETING_PATH, { signal: AbortSignal.timeout(PATIENCE) });
    const answer: unknown = await response.json();
    return isGreetingAnswer(answer) ? answer : { state: 'away' };
  } catch {
    return { state: 'away' };
  }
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
