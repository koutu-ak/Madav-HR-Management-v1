import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { openRecords } from '@madav-hr-management-v1/records';
import { answerGreeting } from '@madav-hr-management-v1/rules';
import { GREETING_PATH } from '@madav-hr-management-v1/shared';
import fastify, { LogController } from 'fastify';
import type { Settings } from './settings.ts';
import { shapeRecords } from './shaping.ts';

export interface RunningServer {
  /** What a person opens in the browser. */
  address: string;
  /** Answers what was asked already, takes nothing new, and lets the records go. */
  close(): Promise<void>;
}

/** Puts the parts together and starts to answer. The records may be away: that is said on the page, and is no reason not to start. */
export async function startServer(settings: Settings, { log = true } = {}): Promise<RunningServer> {
  const pageFolder = path.resolve(settings.pageFolder);
  if (!fs.existsSync(path.join(pageFolder, 'index.html'))) {
    throw new Error(`The setting PAGE_FOLDER names a folder without a built page: ${pageFolder}`);
  }

  const app = fastify({ logger: log, logController: new LogController({ disableRequestLogging: true }) });

  // The page asks every few seconds while the records are away. A fault is written down once, and once more when it is over.
  let fault = '';
  const report = (what: unknown) => {
    const now = String(what);
    if (now !== fault) app.log.error({ err: what }, 'The records cannot be reached');
    fault = now;
  };
  const records = openRecords(settings.databaseUrl, { onLost: (lost) => app.log.warn({ err: lost }, 'A connection to the records was lost') });
  let stopShaping = () => { /* it has not begun */ };
  app.addHook('onClose', () => {
    stopShaping();
    return records.close();
  });

  app.get(GREETING_PATH, async (_request, reply) => {
    const answer = await answerGreeting(records, report);
    if (answer.state === 'greeting' && fault) {
      app.log.info('The records are reached again');
      fault = '';
    }
    return reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });

  await app.register(fastifyStatic, {
    root: pageFolder,
    cacheControl: false,
    // A built file carries its content in its name, so it may be kept for good. The page itself is asked for each time.
    setHeaders: (reply, file) => {
      const kept = path.relative(pageFolder, file).startsWith(`assets${path.sep}`);
      reply.header('cache-control', kept ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  // The page has many addresses, and the browser may ask for any of them: a reload, a kept link. It gets the page, which knows its places.
  // Only a browser that opens an address asks for "text/html". A file that is missing, and everything under /api/, stays an error.
  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const opens = request.method === 'GET' && request.headers.accept?.includes('text/html') && !/^\/(api|assets)(\/|$)/.test(path);
    if (opens) return reply.code(200).sendFile('index.html');
    return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'There is nothing at this address.' });
  });

  try {
    const address = await app.listen({ host: settings.host, port: settings.port });
    // Beside the answering: the page is there at once, and says so while the records are not ready.
    stopShaping = shapeRecords(records, app.log);
    return { address, close: () => app.close() };
  } catch (cause) {
    await app.close();
    if ((cause as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new Error(`Another program answers on ${settings.host}, port ${settings.port}, already.`, { cause });
    throw cause;
  }
}
