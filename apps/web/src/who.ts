// Who is signed in with this browser. The server says it, and the page asks again whenever it could have changed: docs/reference/signing-in.md.
import { isDoneAnswer, isWhoAnswer, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, SIGN_OUT_PATH, type WhoAnswer } from '@madav-hr-management-v1/shared';
import { useEffect, useSyncExternalStore } from 'react';
import { askServer, whenNotThere } from './ask.ts';
import { numberOf } from './faults.ts';

/** How often it looks while the page is seen, and how soon while nobody can say it, in milliseconds. */
const AGAIN = 10_000;
const SOON = 3000;

let known: WhoAnswer | undefined;
const listeners = new Set<() => void>();
const listen = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
function learn(answer: WhoAnswer): void {
  // The same answer draws nothing anew.
  if (JSON.stringify(answer) === JSON.stringify(known)) return;
  known = answer;
  for (const tell of listeners) tell();
}

/** Undefined: it is not known yet. "away": nobody can say it now, and each screen says by itself what is away. */
export const useWho = (): WhoAnswer | undefined => useSyncExternalStore(listen, () => known, () => known);

let asking: Promise<void> | undefined;
/** Asks who is signed in. Many that ask at once share one question. */
export function lookWho(): Promise<void> {
  asking ??= (async () => {
    const answer = await askServer(SIGN_IN_PATH, isWhoAnswer, (fault) => { numberOf(fault, 'sign-in'); });
    asking = undefined;
    // While it cannot be said, whoever was signed in stays: the page would only forget what somebody was typing. No door opens by that.
    if (answer === undefined || answer === 'not there' || answer.state === 'away') { if (!known) learn({ state: 'away' }); } else learn(answer);
  })();
  return asking;
}

/** Looks now and then, and at once when somebody comes back to the page: they can have been signed out on another device. */
export function useLooking(): void {
  useEffect(() => {
    let next: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const look = async () => {
      clearTimeout(next);
      if (document.visibilityState === 'visible') await lookWho();
      if (!stopped) next = setTimeout(look, known === undefined || known.state === 'away' ? SOON : AGAIN);
    };
    const come = () => { if (document.visibilityState === 'visible') void look(); };
    whenNotThere(() => { if (known?.state === 'signed-in') void lookWho(); });
    void look();
    addEventListener('pageshow', come);
    document.addEventListener('visibilitychange', come);
    return () => { stopped = true; clearTimeout(next); removeEventListener('pageshow', come); document.removeEventListener('visibilitychange', come); };
  }, []);
}

/** Done, or the number of the fault, which can be empty. */
type Done = { number?: string };
async function change(path: string, method: 'POST' | 'PUT', what: object): Promise<Done> {
  let number: string | undefined;
  const answer = await askServer(path, isDoneAnswer, (fault) => { number = numberOf(fault, 'sign-in'); }, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });
  // "Not there": nobody is signed in any more, and the page learns that now.
  const done = answer === 'not there' || answer?.state === 'done';
  if (done) await lookWho();
  return done ? {} : { number: number ?? '' };
}
export const isSignedIn = (): boolean => known?.state === 'signed-in';
export const signOut = (everywhere: boolean): Promise<Done> => change(SIGN_OUT_PATH, 'POST', { everywhere });
export const chooseCompany = (company: string): Promise<Done> => change(SIGN_IN_COMPANY_PATH, 'PUT', { company });
