// What is named for one transaction beside a company: an account, the address somebody types, the mark of a sign-in or of a browser, an email.
// PostgreSQL shows the lines of the tables below for that one alone, and no line where nothing is named. What the role of the app can find out all the same: docs/reference/signing-in.md.
import type { Ask } from './faults.ts';

export interface Named {
  /** The key of an account. */
  account?: string;
  address?: string;
  /** The mark of the key a browser carries while somebody is signed in there. */
  session?: Buffer;
  /** The mark of the key a browser carries always. */
  browser?: Buffer;
  /** And that of the key that takes its place. */
  new_browser?: Buffer;
  /** The key of an email to somebody who has an account. */
  email?: string;
  /** The mark of the key of an invitation. */
  invitation?: Buffer;
}

const named = (what: keyof Named) => `nullif(current_setting('madav.${what}', true), '')`;

/** The rules of one of these tables. */
export interface NamedRule {
  /** Whose line is there. */
  sees: string;
  /** Which lines can be taken out without being seen: those that have run out. */
  goes?: string;
}
/** They hold word for word. A change may say no other, and the check of the closed-off tables looks for these. */
export const NAMED_RULES: Record<string, NamedRule> = {
  account: { sees: `id = ${named('account')}::uuid or address = ${named('address')}` },
  account_company: { sees: `account = ${named('account')}::uuid` },
  session: { sees: `account = ${named('account')}::uuid or mark = decode(${named('session')}, 'hex')`, goes: 'until < now()' },
  known_browser: { sees: `mark = decode(${named('browser')}, 'hex') or mark = decode(${named('new_browser')}, 'hex')`, goes: "since < now() - interval '400 days'" },
  sign_in: { sees: `browser = decode(${named('browser')}, 'hex')`, goes: "asked < now() - interval '10 minutes'" },
  email_to_account: { sees: `id = ${named('email')}::uuid` },
  company_invitation: { sees: `mark = decode(${named('invitation')}, 'hex') or account = ${named('account')}::uuid`, goes: "until < now() - interval '30 days'" },
};

/**
 * The app may make a company only out of an invitation that holds, for the account that took it up. This rule binds the role of the app alone: whoever owns the tables can make an invitation anyway.
 * It holds word for word, as those above do.
 */
export const MAKES_COMPANY = { role: 'madav_app', rule: `exists (select from company_invitation i
  where i.company = company.id and i.account = ${named('account')}::uuid and i.used is null and i.taken_back is null and i.until > now())` };

/** PostgreSQL forgets them at the end of the transaction. */
export const NAMES = `select ${['account', 'address', 'session', 'browser', 'new_browser', 'email', 'invitation'].map((what, i) => `set_config('madav.${what}', $${i + 1}, true)`).join(', ')}`;
export const namesOf = ({ account = '', address = '', session, browser, new_browser: next, email = '', invitation }: Named): string[] => [account, address, ...[session, browser, next].map((mark) => mark?.toString('hex') ?? ''), email, invitation?.toString('hex') ?? ''];
/** Names these, and nothing else any more. */
export async function nameNow(ask: Ask, now: Named): Promise<void> { await ask(NAMES, namesOf(now)); }
