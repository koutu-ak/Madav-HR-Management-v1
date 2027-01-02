// The doors for the places, teams and legal companies of a company, and for who belongs where: docs/reference/places-and-teams.md.
import { maybeKept, type CompanyRecords } from '@madav-hr-management-v1/records';
import { answerBelonging, answerPart, answerParts, partToAdd } from '@madav-hr-management-v1/rules';
import { BELONGING_PATH, belongingSentOf, companyParts, isPartKey, newPartOf, PART_PATHS, partChangeOf, PARTS_PATH, type LogPerson, type PartDone } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';

interface Parts {
  /** What belongs to the company of the one who asks, where they are its first person. To everybody else nothing is there. */
  ownOfFirst: (request: FastifyRequest) => Promise<CompanyRecords | undefined>;
  personOf: (request: FastifyRequest) => Promise<LogPerson | undefined>;
  faults: Pick<Faults, 'report'>;
}
/** The name of the key in the address of each, which is also how the check of the doors makes a real one. */
const KEYS = { place: 'place', team: 'team', 'legal-company': 'legalCompany' } as const;

export function addPartDoors(app: App, { ownOfFirst, personOf, faults }: Parts): void {
  const small = { bodyLimit: 8192 };
  const send = <T extends { state: string }>(reply: FastifyReply, answer: T | undefined) => (answer ? reply.code(['away', 'not-done', 'unknown'].includes(answer.state) ? 503 : 200).header('cache-control', 'no-store').send(answer) : notThere(reply));
  /** One act: `read` takes what was sent apart, and gives back what is to be done. Undefined: it was asked wrongly. */
  const acts = (read: (request: FastifyRequest) => ((own: CompanyRecords, who: LogPerson) => Promise<PartDone | undefined>) | undefined) => async (request: FastifyRequest, reply: FastifyReply) => {
    const [own, who] = [await ownOfFirst(request), await personOf(request)];
    if (!own || !who) return notThere(reply);
    const work = read(request);
    return work ? send(reply, await answerPart(() => work(own, who), noted(faults, request, reply), maybeKept)) : refuse(reply, 400);
  };
  const keyIn = (request: FastifyRequest, name: string) => (request.params as Record<string, string>)[name] ?? '';
  /** What is no key at all is the key of nothing. */
  const nothing = async () => undefined;

  app.get(PARTS_PATH, async (request, reply) => send(reply, await answerParts(await ownOfFirst(request), noted(faults, request, reply))));
  app.get(BELONGING_PATH, async (request, reply) => send(reply, await answerBelonging(await ownOfFirst(request), noted(faults, request, reply))));
  for (const part of companyParts) {
    app.post(PART_PATHS[part], small, acts((request) => {
      const sent = newPartOf(part, request.body);
      const add = sent && partToAdd(part, sent);
      return add && ((own, who) => own.addPart(who, add));
    }));
    app.put(`${PART_PATHS[part]}/:${KEYS[part]}`, small, acts((request) => {
      const change = partChangeOf(part, request.body);
      const id = keyIn(request, KEYS[part]);
      return change && (isPartKey(id) ? (own, who) => own.changePart(who, part, id, change) : nothing);
    }));
  }
  app.put(`${BELONGING_PATH}/:person`, small, acts((request) => {
    const to = belongingSentOf(request.body);
    const id = keyIn(request, 'person');
    return to && (isPartKey(id) ? (own, who) => own.changeBelonging(who, id, to) : nothing);
  }));
}
