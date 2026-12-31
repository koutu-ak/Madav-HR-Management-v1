import { setTimeout as wait } from 'node:timers/promises';
import type { Records } from '@madav-hr-management-v1/records';
import type { Alarms } from './alarms.ts';
import type { Faults } from './faults.ts';
import type { Log } from './log.ts';

export interface Watching {
  /** How often the records are asked whether they are there, in milliseconds. */
  every: number;
  /** How long they are away before it is an alarm. A new start of theirs takes a few seconds, and is none. */
  alarmAfter: number;
}

export const WATCHING: Watching = { every: 10_000, alarmAfter: 30_000 };

/**
 * Asks the records again and again whether they are there, also while nobody uses the app. While they are away nobody can work:
 * that is written down, and raised as an alarm when it lasts. What it gives back ends it.
 */
export function watchRecords(
  records: Pick<Records, 'reached'>,
  { faults, alarms, log }: { faults: Pick<Faults, 'report'>; alarms: Pick<Alarms, 'raise' | 'end'>; log: Log },
  { every, alarmAfter }: Watching = WATCHING,
): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  const run = async () => {
    let away: number | undefined;
    // An alarm of the time before this start can still stand there.
    let over = false;
    for (;;) {
      try {
        await records.reached();
        if (away !== undefined) log.info('The records are reached again');
        away = undefined;
        if (!over) await alarms.end('app-down', 'records');
        over = true;
      } catch (fault) {
        if (signal.aborted) return;
        faults.report(fault, 'records');
        away ??= Date.now();
        over = false;
        if (Date.now() - away >= alarmAfter) await alarms.raise('app-down', 'records');
      }
      await wait(every, undefined, { signal });
    }
  };
  run().catch(() => { if (!signal.aborted) log.error('The records are not watched any more'); });
  return () => ended.abort();
}

/** Whether the records are reached. Many that ask at once share one question, so that a door open to anybody never keeps them busy. */
export function askReached(records: Pick<Records, 'reached'>, fresh = 1000): () => Promise<boolean> {
  let last: { at: number; is: Promise<boolean> } | undefined;
  return () => {
    if (!last || Date.now() - last.at >= fresh) last = { at: Date.now(), is: records.reached().then(() => true, () => false) };
    return last.is;
  };
}
