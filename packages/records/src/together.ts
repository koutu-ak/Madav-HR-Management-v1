// Several questions that belong together and to no company. What belongs to one is asked in src/companies.ts.
import type { Pool, PoolClient } from 'pg';
import { fromRecords, type Ask } from './faults.ts';
import { nameNow, type Named } from './named.ts';

/** All of it is kept, or nothing. `named`: whose lines are there. */
export type Together = <T>(named: Named, work: (ask: Ask) => Promise<T>) => Promise<T>;

export const askTogether = (pool: Pool): Together => async (named, work) => {
  let client: PoolClient;
  try { client = await pool.connect(); } catch (fault) { throw fromRecords(fault); }
  const lost = () => undefined;
  client.on('error', lost);
  const ask: Ask = async <T extends object>(sql: string, values?: unknown[]) => {
    try { return (await client.query<T>(sql, values)).rows; } catch (fault) { throw fromRecords(fault); }
  };
  let over = false;
  try {
    await ask('begin');
    await nameNow(ask, named);
    const found = await work(ask);
    await ask('commit');
    over = true;
    return found;
  } catch (fault) {
    over = await ask('rollback').then(() => true, () => false);
    throw fault;
  } finally {
    client.off('error', lost);
    // In doubt the connection is closed, and with it goes the transaction.
    client.release(!(over && client.getTransactionStatus() === 'I'));
  }
};
