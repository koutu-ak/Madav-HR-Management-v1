import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import { NoTrialFault, openInvitations, openRecords, openTrialVersion, RoleFault, type CompanyRecords } from '@madav-hr-management-v1/records';
import { answerCompany, answerGreeting } from '@madav-hr-management-v1/rules';
import { COMPANIES_PATH, GREETING_PATH, HEALTH_PATH, VERSION_PATH, type LogPerson, type VersionAnswer } from '@madav-hr-management-v1/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { keepAlarms, type Alarm } from './alarms.ts';
import { noted, notThere, openApp } from './answering.ts';
import { addEmailDoors } from './email-doors.ts';
import { keepEmails } from './emails.ts';
import { addFaultDoors } from './fault-doors.ts';
import { keepFaults } from './faults.ts';
import { addLogDoors } from './log-doors.ts';
import { keepLogs } from './log-keeping.ts';
import { openLock } from './lock.ts';
import { openLog } from './log.ts';
import { changes, guardDoors } from './open-doors.ts';
import { addPartDoors } from './part-doors.ts';
import { countDoors, placeOf, slowDown } from './places.ts';
import { askRoleLater, refusal, sayTooMuch } from './role.ts';
import { CODES_FOR_ALL, NOT_THIS_WAY, trialWay, ways, type Way } from './sending.ts';
import { isThisComputer, type Settings } from './settings.ts';
import { addSetUpDoors } from './set-up-doors.ts';
import { addSettingsDoors } from './settings-doors.ts';
import { shapeFirst, shapeRecords } from './shaping.ts';
import { addSignInDoors, keepSignIns } from './sign-in-doors.ts';
import { addTrialDoors, markedPage, NOT_A_TRIAL } from './trial.ts';
import { watchRecords } from './watching.ts';
import { askWho, cookiesAt, type Who } from './who.ts';

export interface RunningServer {
  /** What a person opens in the browser. */
  address: string;
  /** Writes down that the program broke where nothing held it. Whoever calls it ends the program. */
  broke(): void;
  /** Every address the server has, as "GET /api/greeting". */
  doors: string[];
  /** Comes only when the records were away at the start, and it turns out later that the app may not run with them. Whoever hears it ends the program. */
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
   * For tests alone: who asks, in the place of the sign-in. The key of their company, and their key and name. Undefined: nobody is signed in.
   * Left out, as in every program of ours, only who has signed in is somebody: docs/reference/signing-in.md.
   */
  companyOf?: (request: FastifyRequest) => string | undefined;
  personOf?: (request: FastifyRequest) => LogPerson | undefined;
  /** For tests: where the owner of the company for which somebody asks gets emails. Left out, it is the first person of that company. */
  ownerOf?: (request: FastifyRequest) => string | undefined;
  /** How emails are sent, in the place of the setting. */
  way?: Way;
}

/** So many with an invitation come from one place at once, and then one more every ten seconds. Somebody who sets up a company takes two or three. */
const INVITATIONS = { atOnce: 20, every: 10_000 };

/** Puts the parts together and starts to answer. The records may be away: that is said on the page, and is no reason not to start. */
export async function startServer(settings: Settings, { log: logged = true, tellAlarm, companyOf, personOf, ownerOf, way = settings.emailWay && ways[settings.emailWay] }: Around = {}): Promise<RunningServer> {
  const pageFolder = path.resolve(settings.pageFolder);
  if (!fs.existsSync(path.join(pageFolder, 'index.html'))) {
    throw new Error(`The setting PAGE_FOLDER names a folder without a built page: ${pageFolder}`);
  }

  if (settings.trial && way && way !== trialWay) throw new Error(NOT_THIS_WAY);
  if (!settings.trial && way === trialWay && !isThisComputer(settings.host)) throw new Error(CODES_FOR_ALL);

  const log = openLog(logged);
  const { trial } = settings;
  const version = trial && settings.shapeUrl ? openTrialVersion(settings.shapeUrl) : undefined;
  const records = openRecords(settings.databaseUrl, {
    shapeAddress: settings.shapeUrl, appPassword: settings.appPassword, trial: trial !== undefined, onLost: () => { faults.note('connection-lost', 'records'); },
  });
  const faults = keepFaults(records, log);
  const alarms = keepAlarms(records, log, tellAlarm ?? ((alarm) => emails.tellAlarm(alarm)));
  // The role of the app is made before anything asks with it. While the records are away it is tried again together with their shape.
  const noRole = await records.readyRole().then(() => undefined, (fault: unknown) => (fault instanceof RoleFault ? fault.message : undefined));
  // While the records are away nobody knows it yet. Then it is asked again beside the answering, and until then nothing of a company is given out.
  const around = noRole ? undefined : await records.stepsAround().catch(() => undefined);
  const strange = trial && !noRole && await records.kind().catch(() => undefined) === 'other';
  const not = noRole ?? (around?.length ? refusal(around) : strange ? NOT_A_TRIAL : undefined);
  if (not) {
    await records.close();
    throw new Error(not);
  }
  /** The changes to the records, and in the trial version what it is filled with. Broken off between the two, it still says which changes ran. */
  const ran: string[] = [];
  const shape = async () => {
    ran.push(...await records.shape());
    await version?.fill();
    return ran.splice(0);
  };
  const whyNot = (fault: Error) => (fault instanceof NoTrialFault ? NOT_A_TRIAL : fault.message);
  // In the trial version they run before it answers, so that one whose change fails never takes the place of the version before.
  const shaped = version !== undefined && await shapeFirst({ shape }, log).catch(async (fault: unknown) => {
    faults.report(fault instanceof Error && fault.cause ? fault.cause : fault, 'shape');
    await faults.close();
    await records.close();
    throw fault instanceof Error ? new Error(whyNot(fault), { cause: fault }) : fault;
  });
  if (around) await sayTooMuch(records, log).catch(() => undefined);

  const emails = keepEmails(records.emails, { way, alarmTo: settings.alarmEmail, faults, log });
  const app = openApp(faults, trial && openLock(trial.people, log));
  if (trial && !trial.people.length) log.warn('The setting TRIAL_PEOPLE is missing, so nobody can open the trial version');
  const doors: string[] = [];
  app.addHook('onRoute', ({ method, url }) => { doors.push(...[method].flat().map((one) => `${one} ${url}`)); });
  const cookies = cookiesAt(settings.host);
  const signedIn = askWho(records, cookies);
  const whoIs = companyOf === undefined ? signedIn : async (request: FastifyRequest): Promise<Who | undefined> => {
    const company = companyOf(request);
    return company === undefined ? undefined : { who: company, company, companies: [company], first: async () => true, person: async () => personOf?.(request) };
  };
  // What a machine of the hosting service asks by itself comes through no door, and says nothing of people.
  const came = trial && countDoors();
  if (came) app.addHook('onRequest', (request, _reply, next) => { if (![HEALTH_PATH, VERSION_PATH].includes(request.routeOptions.url ?? '')) came.came(request); next(); });
  // It stands before every door that is added from here on.
  const whoCame = guardDoors(app, { faults, whoIs, carriesOurs: cookies.carries });
  /** The one way from a door to what belongs to a company. It is the company of the one who asks, whatever stands in the address. */
  const own = (request: FastifyRequest): CompanyRecords | undefined => {
    const { company, session } = whoCame(request) ?? {};
    if (company === undefined) return undefined;
    logs.saw(company);
    // Whoever changes something has to be signed in until it is done, and not only when they asked.
    return records.of(company, changes(request) ? session : undefined);
  };
  const person = async (request: FastifyRequest) => whoCame(request)?.person();
  // Until there are rights, the first person of a company alone sees its log, its settings, and what comes next.
  const isFirst = async (request: FastifyRequest) => {
    if (companyOf !== undefined) return true;
    return await whoCame(request)?.first() === true;
  };
  const ownOfFirst = async (request: FastifyRequest) => (await isFirst(request) ? own(request) : undefined);
  /** Whoever comes with an invitation is counted by the place they come from. */
  const pace = slowDown(INVITATIONS);
  const waits = (request: FastifyRequest) => pace(placeOf(request, settings.frontDoors ?? 0));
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
  addSignInDoors(app, { records, cookies, whoIs, faults, waits, trialEmails: way === trialWay });
  addSetUpDoors(app, { records, cookies, whoCame, faults, waits });
  addSettingsDoors(app, { ownOfFirst, personOf: person, faults });
  addPartDoors(app, { ownOfFirst, personOf: person, faults });
  addFaultDoors(app, { records, faults, alarms, watchPage: settings.watchPage ?? false, ...(came && { doors: () => ({ set: settings.frontDoors ?? 0, seen: came.seen() }) }) });

  addEmailDoors(app, { records, faults, trial: way === trialWay });
  addLogDoors(app, {
    own, personOf: person, seesLog: isFirst, ownerOf: async (request) => (ownerOf ? ownerOf(request) : own(request)?.firstAddress()),
    faults, brokenOf: (request) => logs.brokenOf(whoCame(request)?.company ?? ''), logPage: settings.logPage ?? false,
  });

  app.get(VERSION_PATH, async (_request, reply) => reply.header('cache-control', 'no-store').send({ commit: settings.commit ?? 'unknown' } satisfies VersionAnswer));
  const page = trial && markedPage(path.join(pageFolder, 'index.html'));
  const sendPage = (reply: FastifyReply) => (page === undefined ? reply.sendFile('index.html') : reply.header('cache-control', 'no-cache').type('text/html; charset=utf-8').send(page));
  if (version) {
    addTrialDoors(app, { records, version, invitations: openInvitations(settings.shapeUrl ?? ''), faults, whoIs });
    for (const address of ['/', '/index.html']) app.get(address, async (_request, reply) => sendPage(reply));
  }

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
    if (opens) return sendPage(reply.code(200));
    return notThere(reply);
  });

  try {
    const address = await app.listen({ host: settings.host, port: settings.port });
    log.info(`Server listening at ${address}`);
    // Beside the answering: the page is there at once, and says so while the records are not ready.
    let refuse: (why: string) => void = () => undefined;
    const refused = new Promise<string>((tell) => { refuse = tell; });
    const shapeLater = async () => shape().catch((fault: unknown) => {
      if (!(fault instanceof RoleFault || fault instanceof NoTrialFault)) throw fault;
      refuse(whyNot(fault));
      return [];
    });
    const stops = [watchRecords(records, { faults, alarms, log }), keepSignIns(records, faults)];
    if (!shaped) stops.push(shapeRecords({ shape: shapeLater }, log, undefined, (fault) => { faults.report(fault, 'shape'); }));
    if (!around) stops.push(askRoleLater(records, log, (why) => { log.error('The role of the app could see every company, so the app ends'); refuse(why); }));
    stopWork = () => { for (const stop of stops) stop(); };
    return { address, doors, refused, sending: emails.sending, broke: () => { faults.note('program-ended', 'server'); }, close: () => app.close() };
  } catch (cause) {
    await app.close();
    if ((cause as NodeJS.ErrnoException).code === 'EADDRINUSE') throw new Error(`Another program answers on ${settings.host}, port ${settings.port}, already.`, { cause });
    throw cause;
  }
}
