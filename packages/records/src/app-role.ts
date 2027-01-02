// Makes the role the app asks with, where nobody gives the order by hand: docs/reference/records.md, "The two roles".
import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { Client, DatabaseError } from 'pg';
import { APP_ROLE } from './companies.ts';
import { fromRecords } from './faults.ts';

/** The address the app asks with: the same records as the owner's address, with the app's role and its password. */
export const appAddress = (ownerAddress: string, password: string): string => Object.assign(new URL(ownerAddress), { username: APP_ROLE, password: encodeURIComponent(password) }).href;

/** The role could not be made, and trying again does not help. The message may be written down: no word of PostgreSQL stands in it. */
export class RoleFault extends Error { override name = 'RoleFault'; }

// Any number, as long as it stays the same: two copies of the app that start at once make the role one after the other.
const LOCK = 5_900_059;

/**
 * Looks whether the app's role is there and opens with this password, and makes or mends it where not. It runs before each start, and changes nothing when all is right.
 * A RoleFault says that it can never go well. Anything else is a fault of the moment: the records are away.
 */
export async function makeAppRole(ownerAddress: string, password: string, connectLimit = 3000): Promise<void> {
  const open = async (address: string) => {
    const client = new Client({ connectionString: address, connectionTimeoutMillis: connectLimit, query_timeout: 10_000 });
    // Lost in the middle, the question under way fails by itself. Without a listener the whole process would end.
    client.on('error', () => undefined);
    try { await client.connect(); } catch (fault) { await client.end().catch(() => undefined); throw fault; }
    return client;
  };
  let owner: Client | undefined;
  try {
    owner = await open(ownerAddress);
    await owner.query("select set_config('lock_timeout', '5s', false)");
    await owner.query('select pg_advisory_lock($1)', [LOCK]);
    const { rowCount: there } = await owner.query('select from pg_roles where rolname = $1', [APP_ROLE]);
    const opens = async () => { await (await open(appAddress(ownerAddress, password))).end(); };
    if (!there) await owner.query(`create role ${APP_ROLE} login password '${verifierOf(password)}'`);
    else {
      await opens().catch(async (fault: unknown) => {
        if (!(fault instanceof DatabaseError) || !fault.code?.startsWith('28')) throw fault;
        await owner?.query(`alter role ${APP_ROLE} login password '${verifierOf(password)}'`);
      });
    }
    // A right the app never needs. Only the owner of the database can take it away: where that is somebody else, the app says so in its log.
    await owner.query("do $$ begin execute format('revoke temporary on database %I from public', current_database()); end $$").catch((fault: unknown) => {
      if (!(fault instanceof DatabaseError) || fault.code !== '42501') throw fault;
    });
    await opens();
  } catch (fault) {
    const code = fault instanceof DatabaseError ? fault.code ?? '' : '';
    // Nobody answers, PostgreSQL is starting or has no room, or somebody else holds what is needed: later it can go well.
    if (!code || /^(08|40|53|55|57)/.test(code)) throw fromRecords(fault);
    throw new RoleFault(code.startsWith('28')
      ? `The records do not let the owner of the tables in, or not the role ${APP_ROLE} (code ${code}).`
      : `The role ${APP_ROLE} could not be made (code ${code}). The role in SHAPE_DATABASE_URL has to be allowed to make roles.`);
  } finally { await owner?.end().catch(() => undefined); }
}

/** What PostgreSQL keeps of a password (SCRAM-SHA-256). Worked out here, so that the password itself never reaches its log: https://www.postgresql.org/docs/18/catalog-pg-authid.html */
function verifierOf(password: string): string {
  const [salt, rounds] = [randomBytes(16), 4096];
  const salted = pbkdf2Sync(password, salt, rounds, 32, 'sha256');
  const keyed = (words: string) => createHmac('sha256', salted).update(words).digest();
  const stored = createHash('sha256').update(keyed('Client Key')).digest('base64');
  return `SCRAM-SHA-256$${rounds}:${salt.toString('base64')}$${stored}:${keyed('Server Key').toString('base64')}`;
}
