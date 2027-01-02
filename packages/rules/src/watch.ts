import { faultKinds, type AlarmKind, type FaultArea, type FaultNote, type FrontDoors, type PartState, type WatchAnswer } from '@madav-hr-management-v1/shared';

/** What is known about the app now. Whoever puts the parts together hands it in. */
export interface Watched {
  /** Whether the records answer. */
  reached: boolean;
  faults: FaultNote[];
  /** Whether these are all the notes there are. */
  whole: boolean;
  alarms: { kind: AlarmKind; place: string; since: Date }[];
  /** Only in the trial version. */
  doors?: FrontDoors;
}

/** So long after its last fault a part is not called well, in milliseconds: an hour. */
const LATELY = 3_600_000;

/** Decides what the page for us says: how each part is, and which faults there are, the newest first. */
export function answerWatch({ reached, faults, whole, alarms, doors }: Watched, now = new Date()): WatchAnswer {
  const stateOf = (area: FaultArea): PartState => {
    if (faults.some(({ kind, last }) => faultKinds[kind] === area && now.getTime() - last.getTime() < LATELY)) return 'faults';
    // "Well" is said only by who has read every note.
    return whole ? 'well' : 'unknown';
  };
  return {
    parts: { screens: stateOf('screens'), rules: stateOf('rules'), records: reached ? stateOf('records') : 'away' },
    alarms: alarms.map(({ kind, place, since }) => ({ kind, place, since: since.toISOString() })),
    // Field by field: nothing more than these leaves the server.
    faults: faults.toSorted((a, b) => b.last.getTime() - a.last.getTime())
      .map(({ number, kind, place, count, first, last }) => ({ number, kind, place, count, first: first.toISOString(), last: last.toISOString() })),
    whole,
    ...(doors && { doors }),
  };
}
