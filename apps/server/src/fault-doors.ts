import type { Records } from '@madav-hr-management-v1/records';
import { answerWatch } from '@madav-hr-management-v1/rules';
import { FAULTS_PATH, HEALTH_PATH, HEALTH_RECORDS_PATH, readToldFaults, WATCH_PATH, type FrontDoors, type HealthAnswer } from '@madav-hr-management-v1/shared';
import type { Alarms } from './alarms.ts';
import { aMinute, refuse, type App } from './answering.ts';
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
  /** Through how many doors the questions come: in the trial version alone. */
  doors?: () => FrontDoors;
}

/** The doors for faults: the page sends its own, machines ask whether all is well, and the page for us sees the notes. */
export function addFaultDoors(app: App, { records, faults, alarms, watchPage, doors }: Parts): void {
  app.post(FAULTS_PATH, {
    bodyLimit: LARGEST,
    onRequest: aMinute(A_MINUTE),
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

  // Who may see it is not settled before there are rights. So without the setting this door is not there at all, and with it whoever is signed in gets it.
  if (!watchPage) return;
  app.get(WATCH_PATH, async (_request, reply) => {
    const reached = await isReached();
    // While the records are away nothing is asked of them, and what this server holds itself is shown at once.
    const [notes, going] = reached ? await Promise.all([faults.all(), alarms.going()]) : [{ faults: faults.held(), whole: false }, alarms.own()];
    return reply.header('cache-control', 'no-store').send(answerWatch({ reached, ...notes, alarms: going, doors: doors?.() }));
  });
}
