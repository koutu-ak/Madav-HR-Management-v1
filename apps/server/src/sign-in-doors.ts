// The doors for signing in and out. What holds them: docs/reference/signing-in.md.
import { setTimeout as wait } from 'node:timers/promises';
import type { Records } from '@madav-hr-management-v1/records';
import { answerAskedCode, answerDone, answerTriedCode, answerWho, staysFor } from '@madav-hr-management-v1/rules';
import {
  askedAddressOf, askedWithInvitationOf, chosenCompanyOf, letters, SIGN_IN, SIGN_IN_CODE_PATH, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, SIGN_OUT_PATH, signOutOf, triedCodeOf, type AskedCodeAnswer,
} from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import { emailOf } from './emails.ts';
import type { Faults } from './faults.ts';
import { markOf, markOfCode, newCode, newKey, type Cookies, type Who } from './who.ts';

/** An answer about an address or a code comes after this time, or after twice or three times as long, and never between. So its time tells nothing either. */
const STEP = 300;
/** So many at once ask the records about signing in, and so many more wait for that. Whoever works in the app keeps the other connections, however many come. */
const AT_ONCE = 4;
const WAITING = 400;

interface Parts {
  records: Pick<Records, 'of' | 'signIn'>;
  cookies: Cookies;
  /** Who asks, for the one door here that is open to everybody and says it. */
  whoIs: (request: FastifyRequest) => Promise<Who | undefined>;
  faults: Pick<Faults, 'report'>;
  /** How long a place has to wait that comes with an invitation, in milliseconds. 0: not at all. */
  waits: (request: FastifyRequest) => number;
  /** Emails are trial emails here. */
  trialEmails: boolean;
}

export function addSignInDoors(app: App, { records, cookies, whoIs, faults, waits, trialEmails }: Parts): void {
  const small = { bodyLimit: 4096 };
  const inTurn = places(AT_ONCE, WAITING);
  const send = <T extends { state: string }>(reply: FastifyReply, answer: T) => reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);

  app.get(SIGN_IN_PATH, async (request, reply) => {
    const nobody = async () => {
      const browser = cookies.read(request, 'browser');
      const asked = browser !== undefined && await records.signIn.asked(markOf(browser));
      return { ...(asked && { asked }), ...(trialEmails && { trialEmails }) };
    };
    const answer = await answerWho(() => whoIs(request), async (company) => (await records.of(company).readCompany(company))?.name, nobody, noted(faults, request, reply));
    // That nobody can say it now is an answer as well. Each screen says by itself what is away.
    return reply.header('cache-control', 'no-store').send(answer);
  });

  app.post(SIGN_IN_CODE_PATH, small, async (request, reply) => {
    const { address = askedAddressOf(request.body), invitation } = askedWithInvitationOf(request.body) ?? {};
    if (address === undefined) return refuse(reply, 400);
    const left = invitation === undefined ? 0 : waits(request);
    if (left) return send(reply, { state: 'waits', minutes: Math.ceil(left / 60_000) } satisfies AskedCodeAnswer);
    return atSteps(async () => {
      const browser = cookies.read(request, 'browser') ?? newKey();
      const code = newCode();
      // The email is made for every address, also where nobody gets it: that takes time too.
      const email = emailOf('sign-in-code', address, letters['sign-in-code']({ code, until: new Date(Date.now() + SIGN_IN.holds) }));
      const answer = await answerAskedCode(() => inTurn(() => records.signIn.ask({ address, browser: markOf(browser), code: markOfCode(browser, code), email, ...(invitation !== undefined && { invitation: markOf(invitation) }) })), noted(faults, request, reply));
      reply.header('set-cookie', cookies.give(request, 'browser', browser, SIGN_IN.known));
      return answer;
    }).then((answer) => send(reply, answer));
  });

  app.post(SIGN_IN_PATH, small, async (request, reply) => {
    const tried = triedCodeOf(request.body);
    if (!tried) return refuse(reply, 400);
    return atSteps(async () => {
      const browser = cookies.read(request, 'browser');
      if (browser === undefined) return { state: 'over' } as const;
      const before = cookies.read(request, 'session');
      const [session, newBrowser, second] = [newKey(), newKey(), newCode()];
      const stays = staysFor(tried.own);
      const answer = await answerTriedCode(() => inTurn(() => records.signIn.try({
        browser: markOf(browser), code: markOfCode(browser, tried.code), session: markOf(session), newBrowser: markOf(newBrowser), stays, ...(before !== undefined && { before: markOf(before) }),
        second: { code: markOfCode(browser, second), email: (to) => emailOf('sign-in-code', to, letters['sign-in-code']({ code: second, until: new Date(Date.now() + SIGN_IN.holds), second: true })) },
        waits: (to) => emailOf('sign-in-waits', to, letters['sign-in-waits']({ until: new Date(Date.now() + SIGN_IN.waits) })),
      })), noted(faults, request, reply));
      // When the records did not answer, the browser keeps the key its code goes with. At worst the code is used up, and a new one is needed.
      if (answer.state === 'signed-in') reply.header('set-cookie', [cookies.give(request, 'session', session, stays), cookies.give(request, 'browser', newBrowser, SIGN_IN.known)]);
      return answer;
    }).then((answer) => send(reply, answer));
  });

  app.put(SIGN_IN_COMPANY_PATH, small, async (request, reply) => {
    const company = chosenCompanyOf(request.body);
    const session = cookies.read(request, 'session');
    if (company === undefined) return refuse(reply, 400);
    const answer = session === undefined ? undefined : await answerDone(() => records.signIn.choose(markOf(session), company), noted(faults, request, reply));
    return answer ? send(reply, answer) : notThere(reply);
  });

  app.post(SIGN_OUT_PATH, small, async (request, reply) => {
    const everywhere = signOutOf(request.body);
    const session = cookies.read(request, 'session');
    if (everywhere === undefined) return refuse(reply, 400);
    const answer = session === undefined ? undefined : await answerDone(() => (everywhere ? records.signIn.outEverywhere(markOf(session)) : records.signIn.out(markOf(session))), noted(faults, request, reply));
    if (!answer) return notThere(reply);
    // As long as the records have not ended it, the browser keeps its key: otherwise it would hold on, and nobody could end it from here.
    if (answer.state === 'done') reply.header('set-cookie', cookies.give(request, 'session'));
    return send(reply, answer);
  });
}

/** Does the work, and gives back what came of it at the next full step. */
export async function atSteps<T>(work: () => Promise<T>, step = STEP): Promise<T> {
  const began = performance.now();
  const found = await work();
  const end = began + Math.max(1, Math.ceil((performance.now() - began) / step)) * step;
  // A timer can ring up to a thousandth of a second too early, by how long the work took. So the clock is looked at again.
  for (let left = end - performance.now(); left > 0; left = end - performance.now()) await wait(Math.ceil(left));
  return found;
}

/** Lets so many work at once. The others wait in their order, and where too many wait already, the next one is turned away. */
export function places(most: number, waiting: number): <T>(work: () => Promise<T>) => Promise<T> {
  let busy = 0;
  const line: (() => void)[] = [];
  return async (work) => {
    if (busy >= most) {
      if (line.length >= waiting) throw new Error('Too many ask at once about signing in.');
      await new Promise<void>((next) => { line.push(next); });
    } else busy += 1;
    // Whoever is done gives their place to the next one.
    try { return await work(); } finally { const next = line.shift(); if (next) next(); else busy -= 1; }
  };
}

/** Takes out what has run out, once an hour. Step 76 brings work that runs by itself, and takes this over. What it gives back ends it. */
export function keepSignIns(records: Pick<Records, 'signIn'>, faults: Pick<Faults, 'report'>, { first, every } = { first: 60_000, every: 3_600_000 }): () => void {
  const ended = new AbortController();
  const { signal } = ended;
  const run = async () => {
    for (let pause = first; ; pause = every) {
      await wait(pause, undefined, { signal, ref: false });
      await records.signIn.clean().catch((fault: unknown) => { if (!signal.aborted) faults.report(fault, 'sign-in'); });
    }
  };
  run().catch(() => undefined);   // only the end breaks the pause off
  return () => ended.abort();
}
