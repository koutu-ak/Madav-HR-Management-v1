// The one way of every fault in the page: it gets its number at once, and the server hears of it. How a step uses it: docs/reference/faults.md.
// Only the kind, the screen and a count leave the browser. What the fault itself says stays here: it can carry what somebody typed.
import { faultKinds, faultNumber, FAULTS_PATH, screenPlace, TOLD, type FaultKind, type ToldFault } from '@madav-hr-management-v1/shared';
import { useSyncExternalStore } from 'react';

type PageFaultKind = { [K in FaultKind]: (typeof faultKinds)[K] extends 'screens' ? K : never }[FaultKind];

/** What a question to the server can bring: the number of a fault that the server has written down, or one that only the page knows of. */
export type HeardFault = { number: string } | { kind: PageFaultKind };

/** Between two sendings, and after one that did not arrive, in milliseconds. */
export const PAUSES = { next: 5000, again: 30_000 };

/** Sends faults to the server: the first at once, those that follow together. While the server is away they wait, no more than it takes at once. */
export function openTeller(send: typeof fetch, pauses = PAUSES) {
  let waiting = new Map<string, ToldFault>();
  let resting = false;
  const add = (one: ToldFault) => {
    const key = `${one.kind} ${one.place}`;
    const count = Math.min(TOLD.count, (waiting.get(key)?.count ?? 0) + one.count);
    if (waiting.has(key) || waiting.size < TOLD.faults) waiting.set(key, { ...one, count });
  };
  const go = async () => {
    if (resting || !waiting.size) return;
    resting = true;
    const batch = waiting;
    waiting = new Map();
    let pause = pauses.next;
    try {
      const answer = await send(FAULTS_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ faults: [...batch.values()] }), keepalive: true });
      // Refused for good, as by a server of another version, it is let go.
      if (answer.status === 429 || answer.status >= 500) throw new Error('not taken');
    } catch {
      for (const one of batch.values()) add(one);
      pause = pauses.again;
    }
    setTimeout(() => { resting = false; void go(); }, pause);
  };
  return (kind: PageFaultKind, screen: string): string => {
    const place = screenPlace(screen);
    add({ kind, place, count: 1 });
    void go();
    return faultNumber(kind, place);
  };
}

const tell = openTeller((...what) => fetch(...what));

// A page that is being left breaks off its questions. That is no fault.
let leaving = false;

/** Writes a fault of a screen down, and gives back the number the person sees. `screen` is the name of its place in the menu. */
export function reportFault(kind: PageFaultKind, screen: string): string {
  return leaving ? faultNumber(kind, screenPlace(screen)) : tell(kind, screen);
}

/** The number of what a question brought. Where the server has not written it down, the page does. */
export const numberOf = (fault: HeardFault, screen: string): string => ('number' in fault ? fault.number : reportFault(fault.kind, screen));

// ── What breaks beside the drawing of a screen ──

let shown: string | undefined;
const listeners = new Set<() => void>();
export function showFault(number: string | undefined): void {
  shown = number;
  for (const tellIt of listeners) tellIt();
}
const listen = (tellIt: () => void) => { listeners.add(tellIt); return () => { listeners.delete(tellIt); }; };
/** The number of the last thing that broke in the page beside a screen, until somebody closes it. */
export const useShownFault = (): string | undefined => useSyncExternalStore(listen, () => shown);

/** Hears of everything in the page that nothing else holds, such as a press that breaks. Called once, before the page is drawn. */
export function holdPageFaults(screenNow: () => string): void {
  const broke = () => { if (!leaving) showFault(reportFault('page-broken', screenNow())); };
  // Anything can be thrown, also null or an empty text. This one alone is a remark of the browser about its own drawing, and nothing broke.
  addEventListener('error', (event) => { if (!event.message.startsWith('ResizeObserver loop')) broke(); });
  addEventListener('unhandledrejection', broke);
  addEventListener('pagehide', () => { leaving = true; });
  addEventListener('pageshow', () => { leaving = false; });
}
