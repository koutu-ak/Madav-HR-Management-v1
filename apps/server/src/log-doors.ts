import { maybeKept, type CompanyRecords, type KeepChange } from '@madav-hr-management-v1/records';
import { answerLog, changeLogKeep } from '@madav-hr-management-v1/rules';
import { keepOf, letters, LOG_KEEP_PATH, LOG_PATH, searchOf, type LogPerson } from '@madav-hr-management-v1/shared';
import type { FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import { emailOf } from './emails.ts';
import type { Faults } from './faults.ts';

interface Parts {
  /** What belongs to the company of the one who asks. */
  own: (request: FastifyRequest) => CompanyRecords | undefined;
  personOf: (request: FastifyRequest) => Promise<LogPerson | undefined>;
  /** Whether that person may see it. */
  seesLog: (request: FastifyRequest) => Promise<boolean>;
  /** Where the owner of that company gets emails. */
  ownerOf: (request: FastifyRequest) => Promise<string | undefined>;
  /** What the last check has found wrong, in the company of the one who asks. */
  brokenOf: (request: FastifyRequest) => number | 'keep' | undefined;
  faults: Faults;
  /** The page is handed out. Without it these doors answer as if nothing were there. */
  logPage: boolean;
}

/** The doors of the company's log: its lines, and how long they are kept. */
export function addLogDoors(app: App, { own, personOf, seesLog, ownerOf, brokenOf, faults, logPage }: Parts): void {
  /** Nobody who may not see it learns that it is there, also not while the records are away. */
  const ownWhereOpen = async (request: FastifyRequest) => (logPage && await seesLog(request) ? own(request) : undefined);
  app.get(LOG_PATH, async (request, reply) => {
    const company = await ownWhereOpen(request);
    if (!company) return notThere(reply);
    const search = searchOf(request.query);
    if (!search) return refuse(reply, 400);
    const answer = await answerLog(company, search, brokenOf(request), noted(faults, request, reply));
    return reply.code(answer?.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });
  app.put(LOG_KEEP_PATH, { bodyLimit: 1024 }, async (request, reply) => {
    const company = await ownWhereOpen(request);
    const person = company && await personOf(request);
    if (!company || !person) return notThere(reply);
    const months = keepOf(request.body);
    if (months === undefined) return refuse(reply, 400);
    const owner = await ownerOf(request);
    const tell = owner === undefined ? undefined : (change: KeepChange) => emailOf('log-keep-shorter', owner, letters['log-keep-shorter']({ who: person.name, ...change }));
    const answer = await changeLogKeep(company, person, months, noted(faults, request, reply), maybeKept, tell);
    return reply.code(answer?.state === 'changed' ? 200 : 503).header('cache-control', 'no-store').send(answer);
  });
}
