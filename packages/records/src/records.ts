import { Pool } from 'pg';
import { listChanges, readChanges, runChanges, type ListedChange } from './changes.ts';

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

  return {
    async shape() {
      const run = readChanges().then((changes) => runChanges(address, changes, { connectLimit, signal: closing.signal }));
      shaping.add(run);
      try { return (await run).map(({ file }) => file); } finally { shaping.delete(run); }
    },
    async changes() {
      return listChanges(pool, await readChanges());
    },
    async readGreeting() {
      const found = await pool.query<{ words: string }>('select words from greeting');
      return found.rows[0]?.words;
    },
    async changeGreeting(words) {
      await pool.query('insert into greeting (words) values ($1) on conflict (one) do update set words = excluded.words', [words]);
    },
    async addFirstGreeting(words) {
      await pool.query('insert into greeting (words) values ($1) on conflict (one) do nothing', [words]);
    },
    async close() {
      closing.abort();
      await Promise.allSettled([...shaping, pool.end()]);
    },
  };
}
