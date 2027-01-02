// Makes invitations, and takes them back: us alone, with the address of the role that owns the tables. The role of the app has no right to it, so no question of the app makes one.
// In the trial version a page asks for it, and elsewhere a program that is run by hand: docs/reference/setting-up.md.
import { randomUUID } from 'node:crypto';
import { plainAddress } from '@madav-hr-management-v1/shared';
import { Client } from 'pg';
import { putToAccount, type EmailToSend } from './emails.ts';
import { fromRecords, type Ask } from './faults.ts';
import { nameNow } from './named.ts';
import { HOLDS } from './set-up.ts';

export interface Invitations {
  /** Makes one for this address, and puts its email on the list. Both are kept, or neither. Gives back until when it holds. */
  invite(mark: Buffer, address: string, email: (until: Date) => EmailToSend): Promise<Date>;
  /** False: it is over already, or never was. */
  takeBack(mark: Buffer): Promise<boolean>;
}

export function openInvitations(ownerAddress: string, limit = 3000): Invitations {
  const asOwner = async <T>(work: (ask: Ask) => Promise<T>): Promise<T> => {
    const client = new Client({ connectionString: ownerAddress, connectionTimeoutMillis: limit, query_timeout: limit + 500, statement_timeout: limit });
    client.on('error', () => undefined);
    try {
      await client.connect();
      await client.query('begin');
      const found = await work(async (sql, values) => (await client.query(sql, values)).rows);
      await client.query('commit');
      return found;
    } catch (fault) { throw fromRecords(fault); } finally { await client.end().catch(() => undefined); }   // with the connection goes whatever was not kept
  };
  return {
    invite: (invitation, address, email) => asOwner(async (ask) => {
      const id = randomUUID();
      await nameNow(ask, { invitation, email: id });
      const until = await putInvitation(ask, invitation, address);
      await putToAccount(ask, id, email(until));
      return until;
    }),
    takeBack: (invitation) => asOwner(async (ask) => {
      await nameNow(ask, { invitation });
      return (await ask(`update company_invitation set taken_back = now() where mark = $1 and ${HOLDS} returning mark`, [invitation])).length > 0;
    }),
  };
}

/** Its mark has to be named. `company`: the key the company gets, for the made-up ones alone. */
export async function putInvitation(ask: Ask, mark: Buffer, address: string, company: string = randomUUID()): Promise<Date> {
  const [made] = await ask<{ until: Date }>('insert into company_invitation (mark, address, company) values ($1, $2, $3) returning until', [mark, plainAddress(address), company]);
  if (!made) throw new Error('PostgreSQL does not say until when the invitation holds.');
  return made.until;
}
