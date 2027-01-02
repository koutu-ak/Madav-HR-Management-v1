// The trial version: who one can sign in as there, and which day it is. How it is told apart from the real app: docs/reference/online.md.
// None of these doors is there in the real app.
import fs from 'node:fs';
import { madeUp, type Invitations, type Records, type TrialVersion } from '@madav-hr-management-v1/records';
import { invitedAddressOf, TRIAL_DAY_PATH, TRIAL_INVITATION_PATH, TRIAL_MARK, TRIAL_PATH, trialDayOf, type InvitedAnswer, type TrialAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { aMinute, noted, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';
import { invite } from './inviting.ts';
import type { Who } from './who.ts';

/** Said when the setting TRIAL is on, and the records are not those of a trial. */
export const NOT_A_TRIAL = 'The setting TRIAL is "on", and these records hold companies that are not made up. The trial version never opens those. Take TRIAL out, or give it records of its own.';

const people = madeUp.flatMap((company) => company.people.map(({ id, name, address }) => ({ id, name, address, company: { id: company.id, name: company.name } })));

/** The page with the mark that tells it that this is the trial version. */
export const markedPage = (file: string): string => fs.readFileSync(file, 'utf8').replace(/(?<=<head>)|^(?!.*<head>)/s, `<meta name="${TRIAL_MARK}" content="on">`);

/** Where whoever asks has opened the app. The link in the email leads there. */
const appOf = ({ headers }: FastifyRequest): string => (URL.canParse(headers.origin ?? '') ? headers.origin ?? '' : `${headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${headers.host}`);
/** So many invitations a minute, from all together. */
const A_MINUTE = 30;

interface Parts { whoIs: (request: FastifyRequest) => Promise<Who | undefined>; records: Pick<Records, 'day'>; version: Pick<TrialVersion, 'moveDay'>; invitations: Pick<Invitations, 'invite'>; faults: Pick<Faults, 'report'> }

export function addTrialDoors(app: App, { records, version, invitations, faults, whoIs }: Parts): void {
  /** Does something, and answers with how the trial version is then. Where it cannot be done, nothing was. */
  const answer = async (request: FastifyRequest, reply: FastifyReply, work?: () => Promise<void>) => {
    reply.header('cache-control', 'no-store');
    try {
      await work?.();
      const { now, ahead } = await records.day();
      const me = await (await whoIs(request))?.person();
      return reply.send({ state: 'trial', people, ...(me && { me: me.id }), now: now.toISOString(), ahead } satisfies TrialAnswer);
    } catch (fault) {
      noted(faults, request, reply)(fault);
      return reply.code(503).send({ state: 'away' } satisfies TrialAnswer);
    }
  };
  app.get(TRIAL_PATH, async (request, reply) => answer(request, reply));
  app.post(TRIAL_INVITATION_PATH, { bodyLimit: 4096, onRequest: aMinute(A_MINUTE) }, async (request, reply) => {
    const address = invitedAddressOf(request.body);
    if (address === undefined) return refuse(reply, 400);
    reply.header('cache-control', 'no-store');
    try {
      await invite(invitations, address, appOf(request));
      return reply.send({ state: 'invited' } satisfies InvitedAnswer);
    } catch (fault) {
      noted(faults, request, reply)(fault);
      return reply.code(503).send({ state: 'away' } satisfies InvitedAnswer);
    }
  });
  app.put(TRIAL_DAY_PATH, { bodyLimit: 1024 }, async (request, reply) => {
    const ahead = trialDayOf(request.body);
    return ahead === undefined ? refuse(reply, 400) : answer(request, reply, () => version.moveDay(ahead));
  });
}
