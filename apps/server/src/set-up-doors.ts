// The doors for whoever sets up a company, and for the list of the countries. How it holds together: docs/reference/setting-up.md.
import type { Records } from '@madav-hr-management-v1/records';
import { answerCountries, answerInvitation, answerSetUp, isRightAnswer, takeAnswer } from '@madav-hr-management-v1/rules';
import { COUNTRIES_PATH, INVITATION_PATH, invitationOf, language, SET_UP_PATH, setUpSentOf, type InvitationAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';
import { markOf, type Cookies, type Who } from './who.ts';

interface Parts {
  records: Pick<Records, 'setUp' | 'signIn'>;
  cookies: Cookies;
  whoCame: (request: FastifyRequest) => Who | undefined;
  faults: Pick<Faults, 'report'>;
  /** How long this place has to wait, in milliseconds. 0: not at all. */
  waits: (request: FastifyRequest) => number;
}

export function addSetUpDoors(app: App, { records, cookies, whoCame, faults, waits }: Parts): void {
  const small = { bodyLimit: 8192 };
  // Nobody asks these for their head alone.
  const alone = { exposeHeadRoute: false };
  const send = <T extends { state: string }>(reply: FastifyReply, answer: T | undefined) => (answer ? reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer) : notThere(reply));

  app.post(INVITATION_PATH, small, async (request, reply) => {
    const key = invitationOf(request.body);
    if (key === undefined) return refuse(reply, 400);
    const left = waits(request);
    if (left) return send(reply, { state: 'waits', seconds: Math.ceil(left / 1000) } satisfies InvitationAnswer);
    const session = cookies.read(request, 'session');
    return send(reply, await answerInvitation(records.setUp, markOf(key), session === undefined ? undefined : markOf(session), noted(faults, request, reply)));
  });
  app.get(SET_UP_PATH, alone, async (request, reply) => send(reply, await answerSetUp(records.setUp, whoCame(request)?.session, noted(faults, request, reply))));
  app.put(SET_UP_PATH, small, async (request, reply) => {
    const sent = setUpSentOf(request.body);
    if (!sent || !isRightAnswer(sent)) return refuse(reply, 400);
    const session = whoCame(request)?.session;
    // Asked anew: another press can have made it since this one came in.
    const hasOne = async () => session !== undefined && ((await records.signIn.read(session))?.companies.length ?? 0) > 0;
    return send(reply, await takeAnswer(records.setUp, session, sent, hasOne, noted(faults, request, reply)));
  });
  app.get(COUNTRIES_PATH, alone, async (_request, reply) => reply.header('cache-control', 'no-store').send(answerCountries(language.code)));
}
