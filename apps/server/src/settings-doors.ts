// The doors for the settings of a company, its first person, and the list of what comes next: docs/reference/setting-up.md.
import { maybeKept, type CompanyRecords } from '@madav-hr-management-v1/records';
import { answerChanged, answerNext, answerSettings, changeFrom } from '@madav-hr-management-v1/rules';
import { FIRST_PERSON_PATH, firstPersonOf, NEXT_PATH, nextSentOf, SETTINGS_PATH, settingSentOf, YOUR_NAME_PATH, yourNameOf, type LogPerson } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';

interface Parts {
  /** What belongs to the company of the one who asks, where they are its first person. To everybody else nothing is there. */
  ownOfFirst: (request: FastifyRequest) => Promise<CompanyRecords | undefined>;
  personOf: (request: FastifyRequest) => Promise<LogPerson | undefined>;
  faults: Pick<Faults, 'report'>;
}

export function addSettingsDoors(app: App, { ownOfFirst, personOf, faults }: Parts): void {
  const small = { bodyLimit: 8192 };
  const send = <T extends { state: string }>(reply: FastifyReply, answer: T | undefined) => (answer ? reply.code(['away', 'not-done', 'unknown'].includes(answer.state) ? 503 : 200).header('cache-control', 'no-store').send(answer) : notThere(reply));

  app.get(SETTINGS_PATH, async (request, reply) => send(reply, await answerSettings(await ownOfFirst(request), noted(faults, request, reply))));
  app.put(SETTINGS_PATH, small, async (request, reply) => {
    const [own, who] = [await ownOfFirst(request), await personOf(request)];
    if (!own || !who) return notThere(reply);
    const sent = settingSentOf(request.body);
    const change = sent && changeFrom(sent);
    return change ? send(reply, await answerChanged(() => own.changeSetting(who, change), noted(faults, request, reply), maybeKept)) : refuse(reply, 400);
  });
  app.put(FIRST_PERSON_PATH, small, async (request, reply) => {
    const [own, who] = [await ownOfFirst(request), await personOf(request)];
    if (!own || !who) return notThere(reply);
    const to = firstPersonOf(request.body);
    return to === undefined ? refuse(reply, 400) : send(reply, await answerChanged(() => own.handOver(who, to), noted(faults, request, reply), maybeKept));
  });
  app.put(YOUR_NAME_PATH, small, async (request, reply) => {
    const [own, who] = [await ownOfFirst(request), await personOf(request)];
    if (!own || !who) return notThere(reply);
    const name = yourNameOf(request.body);
    return name === undefined ? refuse(reply, 400) : send(reply, await answerChanged(() => own.changeName(who, name), noted(faults, request, reply), maybeKept));
  });
  app.get(NEXT_PATH, async (request, reply) => send(reply, await answerNext(await ownOfFirst(request), noted(faults, request, reply))));
  app.put(NEXT_PATH, small, async (request, reply) => {
    const own = await ownOfFirst(request);
    if (!own) return notThere(reply);
    const sent = nextSentOf(request.body);
    return sent ? send(reply, await answerChanged(() => own.changeNext(sent.thing, sent.away), noted(faults, request, reply), maybeKept)) : refuse(reply, 400);
  });
}
