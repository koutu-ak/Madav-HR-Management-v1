// The records of the trial version: made-up companies, put in once, and a day that can be moved forward. How it holds: docs/reference/online.md.
// The real app opens none of this. What moves the day is asked with the owner's address, because the role of the app has no right to it.
import { Client } from 'pg';
import { fromRecords, type Ask } from './faults.ts';
import { madeUp } from './made-up.ts';
import { letIn } from './sign-in.ts';

/**
 * Which time it is for the app, inside a question. The one place: what holds on a day, such as the end of a trial period, is asked with this and never with now().
 * In the real app it is the clock itself, whatever stands in the records.
 */
export const timeIn = (trial: boolean): string => (trial ? "(now() + make_interval(days => coalesce((select days_ahead from trial_version), 0)))" : 'now()');

export interface AppDay {
  /** What time it is for the app. */
  now: Date;
  /** By how many days that is ahead of the clock. Always 0 in the real app. */
  ahead: number;
}
export async function readDay(ask: Ask, trial: boolean): Promise<AppDay> {
  const [is] = await ask<AppDay>(trial ? `select ${timeIn(true)} as now, coalesce((select days_ahead from trial_version), 0) as ahead` : 'select now() as now, 0 as ahead');
  if (!is) throw new Error('PostgreSQL does not say what time it is.');
  return is;
}

/** What these records are. "other": a company stands or stood there, and nobody has said that it is made up. */
export async function kindOfRecords(ask: Ask): Promise<'trial' | 'empty' | 'other'> {
  const [is] = await ask<{ there: boolean; used: boolean }>(`select to_regclass('trial_version') is not null as there, coalesce(pg_relation_size(to_regclass('company')), 0) > 0 as used`);
  if (is?.there && (await ask('select from trial_version')).length) return 'trial';
  return is?.used ? 'other' : 'empty';
}

/** These records are not those of a trial. Nothing was written into them. */
export class NoTrialFault extends Error { override name = 'NoTrialFault'; }

export interface TrialVersion {
  /** Says in the records that they are a trial, and puts the made-up companies and people in. What is there already stays. Their shape has to be there. */
  fill(): Promise<void>;
  /** Moves the day, counted from today. 0: back to today. No farther than TRIAL_DAYS in packages/shared: PostgreSQL holds the same. */
  moveDay(ahead: number): Promise<void>;
}

const FIRST_GREETING = 'Welcome to Madav HR.';
// Any number, as long as it stays the same: two copies of the app fill the records one after the other.
const LOCK = 5_900_060;

export function openTrialVersion(ownerAddress: string, limit = 3000): TrialVersion {
  const asOwner = async (work: (client: Client) => Promise<unknown>) => {
    const client = new Client({ connectionString: ownerAddress, connectionTimeoutMillis: limit, query_timeout: limit + 500, statement_timeout: limit });
    client.on('error', () => undefined);
    try { await client.connect(); await work(client); } catch (fault) { throw fault instanceof NoTrialFault ? fault : fromRecords(fault); } finally { await client.end().catch(() => undefined); }
  };
  return {
    fill: () => asOwner(async (client) => {
      await client.query('select pg_advisory_lock($1)', [LOCK]);
      if (await kindOfRecords(async (sql, values) => (await client.query(sql, values)).rows) === 'other') throw new NoTrialFault('These records hold companies that are not made up.');
      // Each by itself: broken off in the middle, the next time goes on from there. That it is a trial is said before any company is in.
      await client.query('insert into trial_version default values on conflict do nothing');
      await client.query('insert into greeting (words) values ($1) on conflict do nothing', [FIRST_GREETING]);
      for (const { id, name, people } of madeUp) {
        // The rule of the table binds its owner too. So each company is written as that company.
        await client.query("select set_config('madav.company', $1, false)", [id]);
        await client.query('insert into company (id, name) values ($1, $2) on conflict do nothing', [id, name]);
        for (const person of people) {
          await client.query("select set_config('madav.address', $1, false)", [person.address]);
          await letIn(async (sql, values) => (await client.query(sql, values)).rows, id, person, person.address);
        }
      }
    }),
    moveDay: (ahead) => asOwner(async (client) => {
      const moved = await client.query('update trial_version set days_ahead = $1', [ahead]);
      if (!moved.rowCount) throw new NoTrialFault('These records are no trial, so their day stays.');
    }),
  };
}
