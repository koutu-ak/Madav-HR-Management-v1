// Who is signed in with this browser. The server says it, and the page asks again whenever it could have changed: docs/reference/signing-in.md.
import { isDoneAnswer, isWhoAnswer, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, SIGN_OUT_PATH, type WhoAnswer } from '@madav-hr-management-v1/shared';
import { useEffect, useSyncExternalStore } from 'react';
import { askAs, askServer } from './ask.ts';
import { numberOf } from './faults.ts';

/** How often it looks while the page is seen, and how soon while nobody can say it, in milliseconds. */
const AGAIN = 10_000;
const SOON = 3000;

let known: WhoAnswer | undefined;
const listeners = new Set<() => void>();
const listen = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/**
 * In another window somebody went over to another company, or somebody else signed in: `another`. Without a company they have not chosen one yet.
 * `undone`: what was pressed here last was not done.
 */
export interface Moved { company?: string; name?: string; another: boolean; undone: boolean }
let moved: Moved | undefined;
/** Something was pressed here, and the server did not do it because this page was made for another company, or for somebody else. */
let refused = false;
let choosing = false;

/** Whom this page shows now: the account, and the company. */
const shownNow = () => (known?.state === 'signed-in' ? `${known.who} ${known.company?.id}` : '');
const companyIn = (who: WhoAnswer | undefined) => (who?.state === 'signed-in' ? who.company : undefined);
function learn(answer: WhoAnswer): void {
  // The same answer draws nothing anew.
  if (JSON.stringify(answer) === JSON.stringify(known)) return;
  const [was, is] = [companyIn(known), companyIn(answer)];
  const signedIn = answer.state === 'signed-in';
  const another = known?.state === 'signed-in' && signedIn && known.who !== answer.who;
  const changed = signedIn && (another || was?.id !== is?.id);
  // Whoever chose it on this page knows it. What was pressed and not done is said in any case.
  moved = changed && (refused || (was !== undefined && !choosing)) ? { company: is?.name, name: answer.name, another, undone: refused } : undefined;
  refused = false;
  known = answer;
  for (const tell of listeners) tell();
}

/** Undefined: it is not known yet. "away": nobody can say it now, and each screen says by itself what is away. */
export const useWho = (): WhoAnswer | undefined => useSyncExternalStore(listen, () => known, () => known);

/** That this page shows another company now than a moment ago, until somebody has read it. */
export const useMoved = (): Moved | undefined => useSyncExternalStore(listen, () => moved, () => moved);
export function readMoved(): void { moved = undefined; for (const tell of listeners) tell(); }

askAs({
  shows: () => (known?.state === 'signed-in' ? { company: known.company?.id, person: known.person ?? known.who } : {}),
  notThere: () => { if (known?.state === 'signed-in') void lookWho(); },
  async elsewhere(changing) {
    const was = shownNow();
    refused ||= changing;
    // An answer that was on its way already can be from before. Then it is asked once more.
    for (let i = 0; i < 2 && shownNow() === was; i += 1) await lookWho();
  },
});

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
/** They made a company here, and are in it now. They know it, so nothing is said of it. */
export async function cameIn(): Promise<void> {
  choosing = true;
  try { await lookWho(); } finally { choosing = false; }
}
export async function chooseCompany(company: string): Promise<Done> {
  choosing = true;
  try { return await change(SIGN_IN_COMPANY_PATH, 'PUT', { company }); } finally { choosing = false; }
}
