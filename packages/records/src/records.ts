import { Pool } from 'pg';
import { makeAppRole } from './app-role.ts';
import { listChanges, readChanges, runChanges, type ListedChange } from './changes.ts';
import { askWithin, companyRecords, mayMakeTemporary, stepsAround, type CompanyRecords } from './companies.ts';
import { emailList, type EmailList } from './emails.ts';
import { addFaults, endAlarm, fromRecords, raiseAlarm, readAlarms, readFaults, type Ask, type KeptAlarm, type KeptFault } from './faults.ts';
import { setUpRecords, type SetUpRecords } from './set-up.ts';
import { asSignedIn, signInRecords, type SignInRecords } from './sign-in.ts';
import { askTogether } from './together.ts';
import { kindOfRecords, readDay, type AppDay } from './trial-version.ts';

/** What can be asked. Everything but `of` belongs to no company: a new one here is named with its reason in test/companies.test.ts. */
export interface Records {
  /**
   * The one way to ask for a company. It is chosen for each question, and never kept for a person: who works for two sees one at a time.
   * `session`: the mark of the sign-in with which somebody changes something. When it does not hold any more, or went over to another company, nothing is done, and it is a `SignedOutFault`.
   */
  of(company: string, session?: Buffer): CompanyRecords;
  /** Why the role of this address could step around what closes the companies off from each other. An empty list: it cannot. */
  stepsAround(): Promise<string[]>;
  /** Whether that role may still make temporary tables, which it never needs. It opens no company by itself. */
  mayMakeTemporary(): Promise<boolean>;
  /** Makes the role the app asks with, where `appPassword` was handed in. Otherwise it does nothing. A fault that stays is a `RoleFault`. */
  readyRole(): Promise<void>;
  /** What these records are: those of a trial, empty ones, or others, which hold companies nobody has said to be made up. */
  kind(): Promise<'trial' | 'empty' | 'other'>;
  /** What time it is for the app. In the trial version the day can be moved forward: whoever asks which day it is asks here. */
  day(): Promise<AppDay>;
  /** Gives the records their shape: runs the changes that have not run yet, and gives back the names of their files. A fault in one is a `ChangeFault`. */
  shape(): Promise<string[]>;
  /** The list of changes, with when each ran. */
  changes(): Promise<ListedChange[]>;
  /** The greeting as it stands now, or undefined where there is none. */
  readGreeting(): Promise<string | undefined>;
  changeGreeting(words: string): Promise<void>;
  /** Puts a greeting in where there is none. One that is there stays. */
  addFirstGreeting(words: string): Promise<void>;
  /** Fails where the records do not answer. */
  reached(): Promise<void>;
  /** Adds these notes to the ones that are there. The same kind and place is one note, whoever writes it. */
  addFaults(faults: KeptFault[]): Promise<void>;
  /** The newest first, and no more than `most`. */
  readFaults(most: number): Promise<KeptFault[]>;
  /** Says whether this case is new. While it goes on it is not raised again, by no copy of the app. */
  raiseAlarm(alarm: KeptAlarm): Promise<boolean>;
  endAlarm(kind: string, place: string): Promise<void>;
  /** The alarms that go on. */
  readAlarms(): Promise<KeptAlarm[]>;
  /** The emails that wait to be sent, of all companies and from us. Only who sends them asks this. */
  emails: EmailList;
  /** Who signs in, and who is signed in. It is asked before anybody knows for which company. */
  signIn: SignInRecords;
  /** Setting up a company. It is asked before there is one. */
  setUp: SetUpRecords;
  close(): Promise<void>;
}

export interface RecordsOptions {
  /** Hears of a connection that is lost while nobody asks. It is no reason to stop: the next question opens a new one. */
  onLost: (fault: Error) => void;
  /** The longest wait for a connection, in milliseconds. */
  connectLimit?: number;
  /** The longest wait for an answer, in milliseconds. */
  askLimit?: number;
  /** The most connections at once. */
  most?: number;
  /** The address of the role that may change the shape. Without it, the shape is changed with the same address, where its role may do that. */
  shapeAddress?: string;
  /** The password of the role the app asks with. Handed in, that role is made with `shapeAddress` where it is not there, before the changes run. */
  appPassword?: string;
  /** The trial version: the day follows what its records say. Without it nothing moves the day. */
  trial?: boolean;
}

/** Opens nothing yet: the first question makes the first connection. So this also works while the records are away. */
export function openRecords(address: string, { onLost, connectLimit = 3000, askLimit = 3000, most = 10, shapeAddress = address, appPassword, trial = false }: RecordsOptions): Records {
  const pool = new Pool({
    connectionString: address,
    max: most,
    keepAlive: true,
    connectionTimeoutMillis: connectLimit,
    // PostgreSQL gives up first and says so. Where not even that arrives, this side gives up a moment later.
    statement_timeout: askLimit,
    query_timeout: askLimit + 500,
    // Work for a company that stops in the middle holds its connection no longer than an answer may take.
    idle_in_transaction_session_timeout: askLimit,
  });
  // Without a listener, a connection lost while idle would end the whole process.
  pool.on('error', onLost);
  const closing = new AbortController();
  const shaping = new Set<Promise<unknown>>();
  // A fault that comes out of a question is marked as one of the records: src/faults.ts tells its kind.
  const ask: Ask = async <T extends object>(sql: string, values?: unknown[]) => {
    try { return (await pool.query<T>(sql, values)).rows; } catch (fault) { throw fromRecords(fault); }
  };
  const within = askWithin(pool);
  const together = askTogether(pool);
  const readyRole = async () => { if (appPassword !== undefined) await makeAppRole(shapeAddress, appPassword, connectLimit); };

  return {
    of: (company, session) => companyRecords(session ? asSignedIn(within, session) : within, company, trial),
    stepsAround: () => stepsAround(ask),
    mayMakeTemporary: () => mayMakeTemporary(ask),
    readyRole,
    kind: () => kindOfRecords(ask),
    day: () => readDay(ask, trial),
    async shape() {
      const run = readyRole().then(() => readChanges()).then((changes) => runChanges(shapeAddress, changes, { connectLimit, signal: closing.signal }));
      shaping.add(run);
      try { return (await run).map(({ file }) => file); } catch (fault) { throw fromRecords(fault); } finally { shaping.delete(run); }
    },
    async changes() {
      return listChanges(pool, await readChanges());
    },
    async readGreeting() {
      const found = await ask<{ words: string }>('select words from greeting');
      return found[0]?.words;
    },
    async changeGreeting(words) {
      await ask('insert into greeting (words) values ($1) on conflict (one) do update set words = excluded.words', [words]);
    },
    async addFirstGreeting(words) {
      await ask('insert into greeting (words) values ($1) on conflict (one) do nothing', [words]);
    },
    async reached() { await ask('select 1'); },
    addFaults: (faults) => addFaults(ask, faults),
    readFaults: (most) => readFaults(ask, most),
    raiseAlarm: (alarm) => raiseAlarm(ask, alarm),
    endAlarm: (kind, place) => endAlarm(ask, kind, place),
    readAlarms: () => readAlarms(ask),
    emails: emailList(ask, within, together),
    signIn: signInRecords(ask, within, together),
    setUp: setUpRecords(within, together),
    async close() {
      closing.abort();
      await Promise.allSettled([...shaping, pool.end()]);
    },
  };
}
