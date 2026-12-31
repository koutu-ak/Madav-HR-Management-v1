import { Pool } from 'pg';
import { listChanges, readChanges, runChanges, type ListedChange } from './changes.ts';
import { addFaults, endAlarm, fromRecords, raiseAlarm, readAlarms, readFaults, type Ask, type KeptAlarm, type KeptFault } from './faults.ts';

export interface Records {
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
  close(): Promise<void>;
}

export interface RecordsOptions {
  /** Hears of a connection that is lost while nobody asks. It is no reason to stop: the next question opens a new one. */
  onLost: (fault: Error) => void;
  /** The longest wait for a connection, in milliseconds. */
  connectLimit?: number;
  /** The longest wait for an answer, in milliseconds. */
  askLimit?: number;
}

/** Opens nothing yet: the first question makes the first connection. So this also works while the records are away. */
export function openRecords(address: string, { onLost, connectLimit = 3000, askLimit = 3000 }: RecordsOptions): Records {
  const pool = new Pool({
    connectionString: address,
    max: 10,
    keepAlive: true,
    connectionTimeoutMillis: connectLimit,
    // PostgreSQL gives up first and says so. Where not even that arrives, this side gives up a moment later.
    statement_timeout: askLimit,
    query_timeout: askLimit + 500,
  });
  // Without a listener, a connection lost while idle would end the whole process.
  pool.on('error', onLost);
  const closing = new AbortController();
  const shaping = new Set<Promise<unknown>>();
  // A fault that comes out of a question is marked as one of the records: src/faults.ts tells its kind.
  const ask: Ask = async <T extends object>(sql: string, values?: unknown[]) => {
    try { return (await pool.query<T>(sql, values)).rows; } catch (fault) { throw fromRecords(fault); }
  };

  return {
    async shape() {
      const run = readChanges().then((changes) => runChanges(address, changes, { connectLimit, signal: closing.signal }));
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
    async close() {
      closing.abort();
      await Promise.allSettled([...shaping, pool.end()]);
    },
  };
}
