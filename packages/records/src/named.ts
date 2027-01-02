// What is named for one transaction beside a company: an account, the address somebody types, or the mark of a sign-in. PostgreSQL shows the lines
// of the tables below for that one alone, and no line where nothing is named. So no question of the app can list them: docs/reference/signing-in.md.
import type { Ask } from './faults.ts';

export interface Named {
  /** The key of an account. */
  account?: string;
  address?: string;
  /** The mark of the key a browser carries. */
  session?: Buffer;
}

const ACCOUNT = "nullif(current_setting('madav.account', true), '')::uuid";
const ADDRESS = "nullif(current_setting('madav.address', true), '')";
const SESSION = "decode(nullif(current_setting('madav.session', true), ''), 'hex')";

/** The one rule of each of these tables, word for word. A change may say no other, and the check of the closed-off tables looks for this one. */
export const NAMED_RULES: Record<string, string> = {
  account: `id = ${ACCOUNT} or address = ${ADDRESS}`,
  account_company: `account = ${ACCOUNT}`,
  session: `account = ${ACCOUNT} or mark = ${SESSION}`,
};

/** PostgreSQL forgets them at the end of the transaction. */
export const NAMES = "select set_config('madav.account', $1, true), set_config('madav.address', $2, true), set_config('madav.session', $3, true)";
export const namesOf = ({ account = '', address = '', session }: Named): string[] => [account, address, session?.toString('hex') ?? ''];
/** Names these, and nothing else any more. */
export async function nameNow(ask: Ask, named: Named): Promise<void> { await ask(NAMES, namesOf(named)); }
