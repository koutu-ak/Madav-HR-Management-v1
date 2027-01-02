// Who gets through a door. Every door asks who is there, and one that is not named here is shut for whoever is not signed in: docs/reference/signing-in.md.
import { COMPANY_HEADER, PERSON_HEADER, type ElsewhereAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';

/** The doors that are open to everybody, each with its reason. A step that opens one more names it here. */
export const OPEN: Record<string, string> = {
  'GET /api/sign-in': 'It says who is signed in, also that nobody is.',
  'POST /api/sign-in': 'Whoever types a code is not signed in yet.',
  'POST /api/sign-in/code': 'The same for whoever asks for one.',
  'POST /api/set-up/invitation': 'Whoever presses the link of an invitation is not signed in yet. Without its key, 256 bits of real chance, it says nothing.',
  'GET /api/greeting': 'The same words for everybody.',
  'POST /api/faults': 'A page can break before anybody is signed in. It takes kinds, places and counts alone.',
  'GET /api/health': 'One word for machines.',
  'GET /api/health/records': 'One word for machines.',
  'GET /api/version': 'Which commit runs, for machines.',
  'GET /api/emails': 'In the trial it stands in for every mailbox, also of whoever waits for a code. Elsewhere nothing is there.',
  'POST /api/emails': 'The same page asks for a test email.',
  'GET /api/trial': 'In the trial version alone, behind its lock: who one can be there.',
  'PUT /api/trial/day': 'In the trial version alone, behind its lock: which day it is there.',
  'GET /': 'The page, the same for everybody.',
  'GET /index.html': 'The page, by its other name.',
  'GET /*': 'The files of the page, the same for everybody.',
};

/** The same for the doors that only the trial version has, behind its lock. */
export const OPEN_IN_TRIAL: Record<string, string> = {
  'POST /api/trial/invitation': 'Whoever tries the app invites a made-up company. Its email stands on the page of the trial emails.',
};

/** The doors for whoever is signed in and has not chosen one of their companies yet. */
export const WITHOUT_COMPANY: Record<string, string> = {
  'PUT /api/sign-in/company': 'Here they choose it.',
  'POST /api/sign-out': 'They can always go.',
  'GET /api/set-up': 'Whoever sets up a company has none yet. It gives back their own answers.',
  'PUT /api/set-up': 'They answer a question there.',
  'GET /api/countries': 'The list of the countries, for the question about it. The same for everybody.',
};

/** Whether a question can change something. */
export const changes = ({ method }: Pick<FastifyRequest, 'method'>): boolean => method !== 'GET' && method !== 'HEAD';

/**
 * Whether what is asked may change something. It may not when it comes from the page of somebody else: a browser sends our cookies along, whoever asks.
 * Every browser says where a question comes from. What says nothing is no browser, unless it carries one of our cookies.
 */
export function comesFromUs({ method, headers }: Pick<FastifyRequest, 'method' | 'headers'>, carriesOurs: boolean): boolean {
  if (!changes({ method })) return true;
  const site = headers['sec-fetch-site'];
  if (site !== undefined) return site === 'same-origin' || site === 'none';
  const { origin, host } = headers;
  if (origin !== undefined) return URL.canParse(origin) && new URL(origin).host === host;
  return !carriesOurs;
}

interface Guards<Who> {
  faults: Pick<Faults, 'report'>;
  /** Who asks. Undefined: nobody. It throws while the records do not say. */
  whoIs: (request: FastifyRequest, door: string) => Promise<Who | undefined>;
  /** Whether the browser carries a cookie of ours. */
  carriesOurs: (request: FastifyRequest) => boolean;
}

/** What is known of whoever comes: the company they have chosen, and their sign-in. Only in tests there is none. */
interface Comes { who?: string; company?: string; session?: Buffer; person?(): Promise<{ id: string } | undefined> }

/**
 * Whether the page that asks was made for another company, or for somebody else, than this sign-in is now. Undefined: it was not.
 * What changes something has to say for whom its page was made, and the company, or that it shows none yet. Reading says it where a page of ours asks. Somebody can open such an address by hand.
 */
async function madeForAnother(request: FastifyRequest, { who, company, session, person }: Comes): Promise<ElsewhereAnswer['state'] | undefined> {
  if (session === undefined) return undefined;
  const differs = (heading: string, is: string | undefined) => (request.headers[heading] !== undefined || changes(request)) && request.headers[heading] !== is;
  if (differs(COMPANY_HEADER, company)) return 'other-company';
  if (request.headers[PERSON_HEADER] === undefined && !changes(request)) return undefined;
  return differs(PERSON_HEADER, (await person?.())?.id ?? who) ? 'other-person' : undefined;
}

/**
 * Stands before every door, also before those that are added later. Gives back who has come through one.
 * It looks twice at whoever changes something: before anything they send is read, and once more when all of it is there. That can take long, and they can be out by then.
 */
export function guardDoors<Who extends Comes>(app: Pick<App, 'addHook'>, { faults, whoIs, carriesOurs }: Guards<Who>): (request: FastifyRequest) => Who | undefined {
  const through = new WeakMap<FastifyRequest, Who>();
  const look = async (request: FastifyRequest, reply: FastifyReply) => {
    const { url } = request.routeOptions;
    // Nothing is at this address. That is said as always.
    if (url === undefined) return undefined;
    const door = `${request.method === 'HEAD' ? 'GET' : request.method} ${url}`;
    if (Object.hasOwn(OPEN, door) || Object.hasOwn(OPEN_IN_TRIAL, door)) return undefined;
    let who: Who | undefined;
    let elsewhere: ElsewhereAnswer['state'] | undefined;
    try {
      who = await whoIs(request, door);
      elsewhere = who && await madeForAnother(request, who);
    } catch (fault) {
      noted(faults, request, reply)(fault);
      return reply.code(503).header('cache-control', 'no-store').send({ state: 'away' });
    }
    if (!who) return notThere(reply);
    if (elsewhere) return reply.code(409).header('cache-control', 'no-store').send({ state: elsewhere } satisfies ElsewhereAnswer);
    if (who.company === undefined && !Object.hasOwn(WITHOUT_COMPANY, door)) return notThere(reply);
    through.set(request, who);
    return undefined;
  };
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => (comesFromUs(request, carriesOurs(request)) ? look(request, reply) : refuse(reply, 403)));
  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => (changes(request) ? look(request, reply) : undefined));
  return (request) => through.get(request);
}
