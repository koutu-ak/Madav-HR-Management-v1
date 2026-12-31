import { setTimeout as wait } from 'node:timers/promises';
import type { Records } from '@madav-hr-management-v1/records';

/** What the server says of a role that could step around what closes the companies off from each other. */
export const refusal = (why: string[]): string => `The setting DATABASE_URL names a role that could see every company, so the app does not run with it: ${why.join('; ')}.
The app needs a role of its own. How it is made: docs/reference/records.md, "The two roles".`;

/**
 * Asks what the role may do until the records have said it. They were away when the app started, so it is told later:
 * `refuse` hears why, where the role is a wrong one. What it gives back ends the asking.
 */
export function askRoleLater(records: Pick<Records, 'stepsAround'>, refuse: (why: string) => void, pause = 1000): () => void {
  const ended = new AbortController();
  const run = async () => {
    for (;;) {
      await wait(pause, undefined, { signal: ended.signal });
      const why = await records.stepsAround().catch(() => undefined);
      if (why?.length && !ended.signal.aborted) refuse(refusal(why));
      if (why) return;
    }
  };
  run().catch(() => undefined);   // only the end breaks the pause off
  return () => ended.abort();
}
