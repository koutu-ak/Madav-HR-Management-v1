import { setTimeout as wait } from 'node:timers/promises';
import { ChangeFault, NoTrialFault, recordsFault, RoleFault, type Records } from '@madav-hr-management-v1/records';
import type { Log } from './log.ts';

export interface Pauses {
  /** Until the records are tried again while they are away, in milliseconds. */
  away: number;
  /** Until a change is tried again that did not get its table. Longer: while it waits, others wait behind it. */
  busy: number;
}

/**
 * Runs the changes the records do not have yet, beside the answering. While the records are away it tries again until they are back.
 * A change that is wrong is written down and not tried again: the app goes on with the shape the records have.
 * Each fault also goes to `report`. What it gives back ends it.
 */
export function shapeRecords(records: Pick<Records, 'shape'>, log: Log, pauses: Pauses = { away: 3000, busy: 30_000 }, report: (fault: unknown) => void = () => undefined): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  const run = async () => {
    let said = '';
    for (;;) {
      try {
        for (const file of await records.shape()) log.info(`The change ${file} has run`);
        log.info('The records have the shape this version needs');
        return;
      } catch (fault) {
        if (signal.aborted) return;
        report(fault);
        const change = fault instanceof ChangeFault ? fault : undefined;
        if (change && !change.again) {
          log.error(`A change to the records did not run, and the app goes on with the shape they had. ${change.plain}`);
          return;
        }
        // While they are away it tries every few seconds. The same fault is written down once.
        const now = String(fault);
        if (now !== said) log.warn(change ? `A change to the records is tried again later. ${change.plain}` : 'The changes to the records wait until the records are reached');
        said = now;
        // Broken off because the records went away, a change held nobody up: then they are only waited for.
        await wait(change && recordsFault(fault) !== 'records-away' ? pauses.busy : pauses.away, undefined, { signal });
      }
    }
  };
  run().catch(() => {
    if (!signal.aborted) log.error('The changes to the records are not tried again');
  });
  return () => ended.abort();
}

/**
 * Runs the changes before the app answers, for a place where the version before goes on answering until this one does. Gives back whether they are done.
 * While the records are away that is no fault, and they run later, beside the answering. What is refused or breaks off is thrown: then this version
 * does not start, and the one before stays. So is a table that stays in use over all the tries.
 */
export async function shapeFirst(records: Pick<Records, 'shape'>, log: Log, { tries = 5, pause = 3000 } = {}): Promise<boolean> {
  for (let turn = 1; ; turn += 1) {
    try {
      for (const file of await records.shape()) log.info(`The change ${file} has run`);
      log.info('The records have the shape this version needs');
      return true;
    } catch (fault) {
      if (fault instanceof RoleFault || fault instanceof NoTrialFault) throw fault;
      if (recordsFault(fault) === 'records-away') return false;
      const change = fault instanceof ChangeFault ? fault : undefined;
      if (turn < tries && (change ? change.again : recordsFault(fault) === 'records-busy')) { await wait(pause); continue; }
      // Without the words of PostgreSQL, which can carry what stands in the records.
      throw new Error(`A change to the records did not run, so this version does not start. ${change?.plain ?? 'The records refused it, or were in use all the time.'}`, { cause: fault });
    }
  }
}
