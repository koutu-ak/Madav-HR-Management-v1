import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { openRecords, type CompanyRecords } from '@madav-hr-management-v1/records';
import { answerCompany, answerGreeting } from '@madav-hr-management-v1/rules';
import { COMPANIES_PATH, GREETING_PATH, type LogPerson } from '@madav-hr-management-v1/shared';
import type { FastifyRequest } from 'fastify';
import { keepAlarms, type Alarm } from './alarms.ts';
import { noted, notThere, openApp } from './answering.ts';
import { addEmailDoors } from './email-doors.ts';
import { keepEmails } from './emails.ts';
import { addFaultDoors } from './fault-doors.ts';
import { keepFaults } from './faults.ts';
import { addLogDoors } from './log-doors.ts';
import { keepLogs } from './log-keeping.ts';
import { openLog } from './log.ts';
import { askRoleLater, refusal, sayTooMuch } from './role.ts';
import { trialWay, ways, type Way } from './sending.ts';
import type { Settings } from './settings.ts';
import { shapeRecords } from './shaping.ts';
import { watchRecords } from './watching.ts';

export interface RunningServer {
  /** What a person opens in the browser. */
  address: string;
  /** Writes down that the program broke where nothing held it. Whoever calls it ends the program. */
  broke(): void;
  /** Every address the server has, as "GET /api/greeting". */
  doors: string[];
  /** Comes only when the records were away at the start, and say later that the role of the app could see every company. Whoever hears it ends the program. */
  refused: Promise<string>;
  /** Switches the sending of emails off and on, for trying alone. */
  sending(on: boolean): void;
  /** Answers what was asked already, takes nothing new, and lets the records go. */
  close(): Promise<void>;
}

export interface Around {
  log?: boolean;
  /** Hears each serious thing once. Without it an alarm becomes an email, where the setting for that names an address. */
  tellAlarm?: (alarm: Alarm) => void | Promise<void>;
  /**
   * The key of the company for which somebody asks. Undefined: nobody knows, and nothing of a company is there.
   * Without it nobody ever does: there is no sign-in yet, which hands it in. An address never says it.
   */
  companyOf?: (request: FastifyRequest) => string | undefined;
  /** Who asks: the key and the name that the log writes down. The step about signing in hands it in, together with the company. */
  personOf?: (request: FastifyRequest) => LogPerson | undefined;
  /** The address of the owner of the company for which somebody asks. The step about setting up a company hands it in. */
  ownerOf?: (request: FastifyRequest) => string | undefined;
  /** How emails are sent, in the place of the setting. */
  way?: Way;
}

/** Puts the parts together and starts to answer. The records may be away: that is said on the page, and is no reason not to start. */
export async function startServer(settings: Settings, { log: logged = true, tellAlarm, companyOf = () => undefined, personOf = () => undefined, ownerOf = () => undefined, way = settings.emailWay && ways[settings.emailWay] }: Around = {}): Promise<RunningServer> {
  const pageFolder = path.resolve(settings.pageFolder);
  if (!fs.existsSync(path.join(pageFolder, 'index.html'))) {
    throw new Error(`The setting PAGE_FOLDER names a folder without a built page: ${pageFolder}`);
  }

  const log = openLog(logged);
  const records = openRecords(settings.databaseUrl, { shapeAddress: settings.shapeUrl, onLost: () => { faults.note('connection-lost', 'records'); } });
  const faults = keepFaults(records, log);
  const alarms = keepAlarms(records, log, tellAlarm ?? ((alarm) => emails.tellAlarm(alarm)));
  // While the records are away nobody knows it yet. Then it is asked again beside the answering, and until then nothing of a company is given out.
  const around = await records.stepsAround().catch(() => undefined);
  if (around?.length) {
    await records.close();
    throw new Error(refusal(around));
  }
  if (around) await sayTooMuch(records, log).catch(() => undefined);

  const emails = keepEmails(records.emails, { way, alarmTo: settings.alarmEmail, faults, log });
  const app = openApp(faults);
  const doors: string[] = [];
  app.addHook('onRoute', ({ method, url }) => { doors.push(...[method].flat().map((one) => `${one} ${url}`)); });
  /** The one way from a door to what belongs to a company. It is the company of the one who asks, whatever stands in the address. */
  const own = (request: FastifyRequest): CompanyRecords | undefined => {
    const company = companyOf(request);
    if (company === undefined) return undefined;
    logs.saw(company);
    return records.of(company);
  };
  const logs = keepLogs((company) => records.of(company), { faults, alarms, log });
  let stopWork = () => { /* it has not begun */ };
  app.addHook('onClose', async () => {
    stopWork();
    logs.stop();
    await emails.stop();
    await faults.close();
    await records.close();
  });

  app.get(GREETING_PATH, async (request, reply) => {
    const answer = await answerGreeting(records, noted(faults, request, reply));
    return reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });
  app.get<{ Params: { company: string } }>(`${COMPANIES_PATH}/:company`, async (request, reply) => {
    const answer = await answerCompany(own(request), request.params.company, noted(faults, request, reply));
    if (!answer) return notThere(reply);
    return reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });
  addFaultDoors(app, { records, faults, alarms, watchPage: settings.watchPage ?? false });

  addEmailDoors(app, { records, faults, trial: way === trialWay });
  addLogDoors(app, { own, personOf, ownerOf, faults, brokenOf: (request) => logs.brokenOf(companyOf(request) ?? ''), logPage: settings.logPage ?? false });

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
    return notThere(reply);
  });

  try {
    const address = await app.listen({ host: settings.host, port: settings.port });
    log.info(`Server listening at ${address}`);
    // Beside the answering: the page is there at once, and says so while the records are not ready.
    const stops = [shapeRecords(records, log, undefined, (fault) => { faults.report(fault, 'shape'); }), watchRecords(records, { faults, alarms, log })];
    const refused = new Promise<string>((tell) => {
      if (!around) stops.push(askRoleLater(records, log, (why) => { log.error('The role of the app could see every company, so the app ends'); tell(why); }));
    });
    stopWork = () => { for (const stop of stops) stop(); };
    return { address, doors, refused, sending: emails.sending, broke: () => { faults.note('program-ended', 'server'); }, close: () => app.close() };
  } catch (cause) {
    await app.close();
    if ((cause as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new Error(`Another program answers on ${settings.host}, port ${settings.port}, already.`, { cause });
    throw cause;
  }
}
