// The trial version: who one is there, and which day it is. How it is told apart from the real app: docs/reference/online.md.
// None of these doors is there in the real app. **The step about signing in** takes the choosing of a person out.
import fs from 'node:fs';
import { madeUp, type MadeUpCompany, type MadeUpPerson, type Records, type TrialVersion } from '@madav-hr-management-v1/records';
import { TRIAL_DAY_PATH, TRIAL_MARK, TRIAL_PATH, TRIAL_PERSON_PATH, trialDayOf, trialPersonOf, type TrialAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';

/** Said when the setting TRIAL is on, and the records are not those of a trial. */
export const NOT_A_TRIAL = 'The setting TRIAL is "on", and these records hold companies that are not made up. The trial version never opens those. Take TRIAL out, or give it records of its own.';

const COOKIE = 'madav-trial-person';
const everybody = madeUp.flatMap((company) => company.people.map((person) => ({ company, person })));
const withKey = (id: string | undefined) => everybody.find(({ person }) => person.id === id);

/** Who this browser is in the trial version. No secret: whoever is let in may be anybody, because nobody there is real. */
export const trialPersonIn = (request: FastifyRequest): { company: MadeUpCompany; person: MadeUpPerson } | undefined =>
  withKey(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.cookie ?? '')?.[1]);

/** The page with the mark that tells it that this is the trial version. */
export const markedPage = (file: string): string => fs.readFileSync(file, 'utf8').replace(/(?<=<head>)|^(?!.*<head>)/s, `<meta name="${TRIAL_MARK}" content="on">`);

interface Parts { records: Pick<Records, 'day' | 'of'>; version: Pick<TrialVersion, 'moveDay'>; faults: Pick<Faults, 'report'> }

export function addTrialDoors(app: App, { records, version, faults }: Parts): void {
  /** Does something, and answers with how the trial version is then. Where it cannot be done, nothing was. */
  const answer = async (request: FastifyRequest, reply: FastifyReply, work: () => Promise<MadeUpPerson | undefined>) => {
    reply.header('cache-control', 'no-store');
    try {
      const me = await work();
      const { now, ahead } = await records.day();
      const people = everybody.map(({ company, person }) => ({ id: person.id, name: person.name, company: { id: company.id, name: company.name } }));
      return reply.send({ state: 'trial', people, ...(me && { me: me.id }), now: now.toISOString(), ahead } satisfies TrialAnswer);
    } catch (fault) {
      noted(faults, request, reply)(fault);
      return reply.code(503).removeHeader('set-cookie').send({ state: 'away' } satisfies TrialAnswer);
    }
  };
  const small = { bodyLimit: 1024 };

  app.get(TRIAL_PATH, async (request, reply) => answer(request, reply, async () => trialPersonIn(request)?.person));
  app.put(TRIAL_PERSON_PATH, small, async (request, reply) => {
    const id = trialPersonOf(request.body);
    const found = id ? withKey(id) : undefined;
    if (id === undefined || (id !== null && !found)) return refuse(reply, 400);
    return answer(request, reply, async () => {
      // When its line cannot be written, nobody is signed in by it.
      if (found) await records.of(found.company.id).signedIn(found.person);
      reply.header('set-cookie', found ? `${COOKIE}=${found.person.id}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax` : `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
      return found?.person;
    });
  });
  app.put(TRIAL_DAY_PATH, small, async (request, reply) => {
    const ahead = trialDayOf(request.body);
    if (ahead === undefined) return refuse(reply, 400);
    return answer(request, reply, async () => {
      await version.moveDay(ahead);
      return trialPersonIn(request)?.person;
    });
  });
}
