import type { Records } from '@madav-hr-management-v1/records';
import { answerWatch } from '@madav-hr-management-v1/rules';
import { FAULTS_PATH, HEALTH_PATH, HEALTH_RECORDS_PATH, readToldFaults, WATCH_PATH, type HealthAnswer } from '@madav-hr-management-v1/shared';
import type { Alarms } from './alarms.ts';
import { refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';
import { askReached } from './watching.ts';

/** The door for the page's faults is open to anybody. So it takes little at once, and not often: in bytes, and in one minute from all together. */
const LARGEST = 4096;
const A_MINUTE = 60;

interface Parts {
  records: Pick<Records, 'reached'>;
  faults: Faults;
  alarms: Pick<Alarms, 'own' | 'going'>;
  watchPage: boolean;
}

/** The doors for faults: the page sends its own, machines ask whether all is well, and the page for us sees the notes. */
export function addFaultDoors(app: App, { records, faults, alarms, watchPage }: Parts): void {
  let minute = 0;
  let came = 0;
  app.post(FAULTS_PATH, {
    bodyLimit: LARGEST,
    // Before the body is read, so that too many cost nothing.
    onRequest: async (_request, reply) => {
      const now = Math.floor(Date.now() / 60_000);
      if (now !== minute) { minute = now; came = 0; }
      came += 1;
      if (came > A_MINUTE) return refuse(reply, 429);
    },
  }, async (request, reply) => {
    const told = readToldFaults(request.body);
    if (!told) return refuse(reply, 400);
    for (const { kind, place, count } of told) faults.note(kind, place, count);
    return reply.code(204).send();
  });

  const isReached = askReached(records);
  app.get(HEALTH_PATH, async (_request, reply) => reply.header('cache-control', 'no-store').send({ state: 'well' } satisfies HealthAnswer));
  app.get(HEALTH_RECORDS_PATH, async (_request, reply) => {
    const reached = await isReached();
    return reply.code(reached ? 200 : 503).header('cache-control', 'no-store').send({ state: reached ? 'well' : 'away' } satisfies HealthAnswer);
  });

  // Nobody signs in yet, so without the setting this door is not there at all.
  if (!watchPage) return;
  app.get(WATCH_PATH, async (_request, reply) => {
    const reached = await isReached();
    // While the records are away nothing is asked of them, and what this server holds itself is shown at once.
    const [notes, going] = reached ? await Promise.all([faults.all(), alarms.going()]) : [{ faults: faults.held(), whole: false }, alarms.own()];
    return reply.header('cache-control', 'no-store').send(answerWatch({ reached, ...notes, alarms: going }));
  });
}
