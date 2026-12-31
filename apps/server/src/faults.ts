// The one way of every fault in the server: it gets its number and is written down. How a step uses it: docs/reference/faults.md.
import { recordsFault, type Records } from '@madav-hr-management-v1/records';
import { faultNumber, isFaultKind, screenPlace, serverPlaces, type FaultKind, type FaultNote } from '@madav-hr-management-v1/shared';
import type { Log } from './log.ts';

export interface Faults {
  /** Makes a place known, such as a door of the server by its pattern. A fault at any other place is written down as "elsewhere". */
  addPlace(place: string): void;
  /** Writes down something that was thrown, and gives back its number. It never fails, and nobody waits for it. */
  report(fault: unknown, place: string): string;
  /** The same, where the kind is known. */
  note(kind: FaultKind, place: string, count?: number): string;
  /** What this server holds because the records have not taken it yet. */
  held(): FaultNote[];
  /** All notes, the newest first. `whole` is false where the records do not give them: then only those this server holds. */
  all(): Promise<{ faults: FaultNote[]; whole: boolean }>;
  /** Tries once more to write what is held. */
  close(): Promise<void>;
}

interface Limits {
  /** The most notes this server holds while the records take none. */
  most?: number;
  /** How long it waits before it tries the records again, in milliseconds. */
  pause?: number;
}

/** The most notes that are read at once. */
const MOST_READ = 500;
/** The same fault stands in the log once an hour. How often it came says its note. */
const SAID_AGAIN = 3_600_000;

const keyOf = ({ kind, place }: Pick<FaultNote, 'kind' | 'place'>) => `${kind} ${place}`;

/** The same fault twice is one note: the counts together, the earliest and the latest time. */
function add(notes: Map<string, FaultNote>, one: FaultNote): void {
  const is = notes.get(keyOf(one));
  notes.set(keyOf(one), !is ? one : {
    ...one,
    count: is.count + one.count,
    first: is.first < one.first ? is.first : one.first,
    last: is.last > one.last ? is.last : one.last,
  });
}

export function keepFaults(records: Pick<Records, 'addFaults' | 'readFaults'>, log: Log, { most = 200, pause = 3000 }: Limits = {}): Faults {
  const places = new Set<string>(serverPlaces);
  const said = new Map<string, number>();
  let held = new Map<string, FaultNote>();
  let writing: Promise<boolean> | undefined;
  let next: ReturnType<typeof setTimeout> | undefined;
  let refused = false;

  const hold = (one: FaultNote) => {
    // Without room, the note is let go and the app works on.
    if (held.has(keyOf(one)) || held.size < most) add(held, one);
  };

  /** Writes what is held, one batch at a time: what comes meanwhile goes together in the next one. */
  const write = (): Promise<boolean> => {
    if (writing) return writing;
    if (!held.size) return Promise.resolve(true);
    writing = (async () => {
      await undefined;   // what comes at the same moment goes into the same batch
      clearTimeout(next);
      next = undefined;
      while (held.size) {
        const batch = held;
        held = new Map();
        try { await records.addFaults([...batch.values()]); } catch {
          const meanwhile = held;
          held = batch;
          for (const one of meanwhile.values()) hold(one);
          if (!refused) log.warn('The notes about faults wait until the records take them');
          refused = true;
          next = setTimeout(() => { void write(); }, pause);
          next.unref();
          writing = undefined;
          return false;
        }
        if (refused) log.info('The notes about faults are written again');
        refused = false;
      }
      writing = undefined;
      return true;
    })();
    return writing;
  };

  const note = (kind: FaultKind, where: string, count = 1): string => {
    const place = places.has(where) || (where.startsWith('screen ') && screenPlace(where.slice(7)) === where) ? where : 'elsewhere';
    const now = new Date();
    const number = faultNumber(kind, place);
    const key = keyOf({ kind, place });
    if (now.getTime() - (said.get(key) ?? 0) >= SAID_AGAIN) {
      log.warn(`Fault ${number}: ${kind}, at ${place}`);
      said.set(key, now.getTime());
    }
    hold({ number, kind, place, count, first: now, last: now });
    if (!next) void write();
    return number;
  };

  return {
    addPlace: (place) => { places.add(place); },
    report: (fault, place) => note(recordsFault(fault) ?? 'program-broken', place),
    note,
    held: () => [...held.values()],
    async all() {
      const written = await write();
      const found = await records.readFaults(MOST_READ).catch(() => undefined);
      const all = new Map<string, FaultNote>();
      // A newer version of the app may have written a kind this one does not know.
      for (const one of found ?? []) if (isFaultKind(one.kind)) add(all, { ...one, kind: one.kind });
      for (const one of held.values()) add(all, one);
      return { faults: [...all.values()].sort((a, b) => b.last.getTime() - a.last.getTime()), whole: written && found !== undefined };
    },
    async close() {
      await write();
      clearTimeout(next);
    },
  };
}
