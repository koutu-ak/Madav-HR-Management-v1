import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { openRecords } from '@madav-hr-management-v1/records';
import { answerGreeting } from '@madav-hr-management-v1/rules';
import { GREETING_PATH } from '@madav-hr-management-v1/shared';
import { keepAlarms, type Alarm } from './alarms.ts';
import { noted, openApp } from './answering.ts';
import { addFaultDoors } from './fault-doors.ts';
import { keepFaults } from './faults.ts';
import { openLog } from './log.ts';
import type { Settings } from './settings.ts';
import { shapeRecords } from './shaping.ts';
import { watchRecords } from './watching.ts';

export interface RunningServer {
  /** What a person opens in the browser. */
  address: string;
  /** Writes down that the program broke where nothing held it. Whoever calls it ends the program. */
  broke(): void;
  /** Answers what was asked already, takes nothing new, and lets the records go. */
  close(): Promise<void>;
}

export interface Around {
  log?: boolean;
  /** Hears each serious thing once. The door for step 75, which sends an email. */
  tellAlarm?: (alarm: Alarm) => void | Promise<void>;
}

/** Puts the parts together and starts to answer. The records may be away: that is said on the page, and is no reason not to start. */
export async function startServer(settings: Settings, { log: logged = true, tellAlarm }: Around = {}): Promise<RunningServer> {
  const pageFolder = path.resolve(settings.pageFolder);
  if (!fs.existsSync(path.join(pageFolder, 'index.html'))) {
    throw new Error(`The setting PAGE_FOLDER names a folder without a built page: ${pageFolder}`);
  }

  const log = openLog(logged);
  const records = openRecords(settings.databaseUrl, { onLost: () => { faults.note('connection-lost', 'records'); } });
  const faults = keepFaults(records, log);
  const alarms = keepAlarms(records, log, tellAlarm);

  const app = openApp(faults);
  let stopWork = () => { /* it has not begun */ };
  app.addHook('onClose', async () => {
    stopWork();
    await faults.close();
    await records.close();
  });

  app.get(GREETING_PATH, async (request, reply) => {
    const answer = await answerGreeting(records, noted(faults, request, reply));
    return reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });
  addFaultDoors(app, { records, faults, alarms, watchPage: settings.watchPage ?? false });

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
    log.info(`Server listening at ${address}`);
    // Beside the answering: the page is there at once, and says so while the records are not ready.
    const stops = [shapeRecords(records, log, undefined, (fault) => { faults.report(fault, 'shape'); }), watchRecords(records, { faults, alarms, log })];
    stopWork = () => { for (const stop of stops) stop(); };
    return { address, broke: () => { faults.note('program-ended', 'server'); }, close: () => app.close() };
  } catch (cause) {
    await app.close();
    if ((cause as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new Error(`Another program answers on ${settings.host}, port ${settings.port}, already.`, { cause });
    throw cause;
  }
}
