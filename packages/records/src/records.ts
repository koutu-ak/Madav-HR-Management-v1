import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

export interface Records {
  /** Gives the records their shape. It can run again without harm. */
  shape(): Promise<void>;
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

  return {
    async shape() {
      await pool.query(await readFile(new URL('./shape.sql', import.meta.url), 'utf8'));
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
      await pool.end();
    },
  };
}
