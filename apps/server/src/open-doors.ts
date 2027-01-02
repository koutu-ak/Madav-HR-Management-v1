// Who gets through a door. Every door asks who is there, and one that is not named here is shut for whoever is not signed in: docs/reference/signing-in.md.
import { COMPANY_HEADER, type OtherCompanyAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { noted, notThere, refuse, type App } from './answering.ts';
import type { Faults } from './faults.ts';

/** The doors that are open to everybody, each with its reason. A step that opens one more names it here. */
export const OPEN: Record<string, string> = {
  'GET /api/sign-in': 'It says who is signed in, also that nobody is.',
  'POST /api/sign-in': 'Whoever types a code is not signed in yet.',
  'POST /api/sign-in/code': 'The same for whoever asks for one.',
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

/** The doors for whoever is signed in and has not chosen one of their companies yet. */
export const WITHOUT_COMPANY: Record<string, string> = {
  'PUT /api/sign-in/company': 'Here they choose it.',
  'POST /api/sign-out': 'They can always go.',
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

/** Whether the page shows another company than the one this sign-in is in now. What changes something has to say which one it shows. */
function showsAnother(request: FastifyRequest, { company, session }: { company?: string; session?: Buffer }): boolean {
  if (company === undefined || session === undefined) return false;
  const shown = request.headers[COMPANY_HEADER];
  return shown === undefined ? changes(request) : shown !== company;
}

/**
 * Stands before every door, also before those that are added later. Gives back who has come through one.
 * It looks twice at whoever changes something: before anything they send is read, and once more when all of it is there. That can take long, and they can be out by then.
 */
export function guardDoors<Who extends { company?: string; session?: Buffer }>(app: Pick<App, 'addHook'>, { faults, whoIs, carriesOurs }: Guards<Who>): (request: FastifyRequest) => Who | undefined {
  const through = new WeakMap<FastifyRequest, Who>();
  const look = async (request: FastifyRequest, reply: FastifyReply) => {
    const { url } = request.routeOptions;
    // Nothing is at this address. That is said as always.
    if (url === undefined) return undefined;
    const door = `${request.method === 'HEAD' ? 'GET' : request.method} ${url}`;
    if (Object.hasOwn(OPEN, door)) return undefined;
    let who: Who | undefined;
    try { who = await whoIs(request, door); } catch (fault) {
      noted(faults, request, reply)(fault);
      return reply.code(503).header('cache-control', 'no-store').send({ state: 'away' });
    }
    if (!who || (who.company === undefined && !Object.hasOwn(WITHOUT_COMPANY, door))) return notThere(reply);
    if (!Object.hasOwn(WITHOUT_COMPANY, door) && showsAnother(request, who)) return reply.code(409).header('cache-control', 'no-store').send({ state: 'other-company' } satisfies OtherCompanyAnswer);
    through.set(request, who);
    return undefined;
  };
  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => (comesFromUs(request, carriesOurs(request)) ? look(request, reply) : refuse(reply, 403)));
  app.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => (changes(request) ? look(request, reply) : undefined));
  return (request) => through.get(request);
}
