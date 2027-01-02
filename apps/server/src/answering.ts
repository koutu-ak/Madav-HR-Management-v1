import http, { STATUS_CODES, type IncomingMessage, type ServerResponse } from 'node:http';
import { recordsFault, SignedOutFault } from '@madav-hr-management-v1/records';
import { FAULT_HEADER, wording } from '@madav-hr-management-v1/shared';
import fastify, { LogController, type FastifyBaseLogger, type FastifyReply, type FastifyRequest } from 'fastify';
import type { Faults } from './faults.ts';

/**
 * How long a connection is kept open while nobody asks, in milliseconds. A hosting service keeps its own side open and asks through it again.
 * Closed on this side first, the next question would get no answer.
 */
const KEPT = 120_000;
/**
 * A whole question has to be there after this time, in milliseconds, and it is looked at every second. What the app takes is small. Whoever lets it drip in is cut off.
 * It is the limit for the headings too: with a longer one there, Node.js takes that one for the whole question.
 */
const WHOLE = 15_000;
const LOOKS = { connectionsCheckingInterval: 1000 };

/** Answers in which nothing was done, because whoever asked was signed out meanwhile. */
const out = new WeakSet<FastifyReply>();

/**
 * Fastify, in which no fault is lost and none is told with its text: neither to the one who asked nor to the log.
 * `inFront` sees everything first, whatever is asked. Where it says no, it has answered itself, and nothing else of the server hears of it.
 */
export function openApp(faults: Pick<Faults, 'addPlace' | 'note' | 'report'>, inFront?: (request: IncomingMessage, response: ServerResponse) => boolean, whole = WHOLE) {
  const app = fastify({
    http: LOOKS,
    ...(inFront && { serverFactory: (handler: http.RequestListener) => http.createServer(LOOKS, (request, response) => { if (inFront(request, response)) handler(request, response); }) }),
    loggerInstance: heardFromFastify(faults),
    logController: new LogController({ disableRequestLogging: true }),
    // An address that cannot be read. It is refused as every other wrong question, and not repeated in the answer.
    frameworkErrors: (fault, _request, reply) => { refuse(reply, statusOf(fault) ?? 400); },
  });
  Object.assign(app.server, { keepAliveTimeout: KEPT, headersTimeout: whole, requestTimeout: whole });
  app.addHook('onRoute', ({ url }) => { faults.addPlace(url); });
  // No other page may show ours inside itself: somebody could be led to press there what they do not see.
  app.addHook('onRequest', (_request, reply, next) => { reply.header('content-security-policy', "frame-ancestors 'none'"); next(); });
  // Whatever a rule makes of it, nobody is signed in there any more. So the answer is the one for that.
  app.addHook('preSerialization', async (_request, reply, answer) => (out.has(reply) ? (notThereNow(reply), NOT_THERE) : answer));
  app.setErrorHandler((fault, request, reply) => {
    if (fault instanceof SignedOutFault) return notThere(reply);
    const status = statusOf(fault);
    if (status) return refuse(reply, status);
    noted(faults, request, reply)(fault);
    // They went away behind the guard, before the door knew who asks. It is said as the guard says it: nothing was done.
    if (['records-away', 'records-busy', 'records-full'].includes(recordsFault(fault) ?? '')) return reply.code(503).header('cache-control', 'no-store').send({ state: 'away' });
    return reply.code(500).header('cache-control', 'no-store').send({ state: 'fault' });
  });
  return app;
}
export type App = ReturnType<typeof openApp>;

/** What a door does with a fault: it is written down at the door's pattern, never at the address as it was asked, and its number goes along with the answer. That somebody was signed out meanwhile is none. */
export const noted = (faults: Pick<Faults, 'report'>, request: FastifyRequest, reply: FastifyReply) => (fault: unknown): void => {
  if (fault instanceof SignedOutFault) { out.add(reply); return; }
  reply.header(FAULT_HEADER, faults.report(fault, request.routeOptions.url ?? 'elsewhere'));
};

/** Something was asked wrongly. That is no fault of the app, and nothing of the question is repeated. */
export const refuse = (reply: FastifyReply, statusCode: number) => reply.code(statusCode).send({ statusCode, error: STATUS_CODES[statusCode] });

/** For a door that is open to anybody: before anything is read, it refuses what comes more often in one minute, from all together. */
export function aMinute(most: number): (request: FastifyRequest, reply: FastifyReply) => Promise<FastifyReply | undefined> {
  let minute = 0;
  let came = 0;
  return async (_request, reply) => {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) { minute = now; came = 0; }
    came += 1;
    return came > most ? refuse(reply, 429) : undefined;
  };
}

/**
 * The one answer where nothing is: an address the app does not have, a thing that never was, and a thing of another company. Nobody can tell them apart.
 * It is asked for anew each time. It may be kept, because it says nothing: with "no-store" the browser would wait for ever for somebody to read it.
 */
export const notThere = (reply: FastifyReply) => notThereNow(reply).send(NOT_THERE);
const NOT_THERE = { statusCode: 404, error: 'Not Found', message: wording.notThere.title };
const notThereNow = (reply: FastifyReply) => reply.code(404).header('cache-control', 'no-cache');

function statusOf(fault: unknown): number | undefined {
  const status = (fault as { statusCode?: unknown } | null | undefined)?.statusCode;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}

/** What Fastify itself has to say can carry an address as it was typed. So it is counted as a fault, and its words are left out. */
function heardFromFastify(faults: Pick<Faults, 'note'>): FastifyBaseLogger {
  const nothing = () => undefined;
  const heard = () => { faults.note('program-broken', 'server'); };
  const logger = { level: 'warn', silent: nothing, trace: nothing, debug: nothing, info: nothing, warn: heard, error: heard, fatal: heard, child: () => logger } as unknown as FastifyBaseLogger;
  return logger;
}
