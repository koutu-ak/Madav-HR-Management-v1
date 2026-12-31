import { setTimeout as wait } from 'node:timers/promises';
import { ChangeFault, type Records } from '@madav-hr-management-v1/records';
import type { FastifyBaseLogger } from 'fastify';

export interface Pauses {
  /** Until the records are tried again while they are away, in milliseconds. */
  away: number;
  /** Until a change is tried again that did not get its table. Longer: while it waits, others wait behind it. */
  busy: number;
}

/**
 * Runs the changes the records do not have yet, beside the answering. While the records are away it tries again until they are back.
 * A change that is wrong is written down and not tried again: the app goes on with the shape the records have.
 * What it gives back ends it.
 */
export function shapeRecords(records: Pick<Records, 'shape'>, log: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>, pauses: Pauses = { away: 3000, busy: 30_000 }): () => void {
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
        const change = fault instanceof ChangeFault ? fault : undefined;
        if (change && !change.again) {
          log.error({ err: fault }, `A change to the records did not run, and the app goes on with the shape they had. ${change.message}`);
          return;
        }
        // While they are away it tries every few seconds. The same fault is written down once.
        const now = String(fault);
        if (now !== said) log.warn({ err: fault }, change ? `A change to the records is tried again later. ${change.message}` : 'The changes to the records wait until the records are reached');
        said = now;
        await wait(change ? pauses.busy : pauses.away, undefined, { signal });
      }
    }
  };
  run().catch((fault: unknown) => {
    if (!signal.aborted) log.error({ err: fault }, 'The changes to the records are not tried again');
  });
  return () => ended.abort();
}
