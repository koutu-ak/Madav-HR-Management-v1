// Signing in: who has an account, which companies it may enter, which code holds, and who is signed in. How it holds together: docs/reference/signing-in.md.
// A key or a code never comes in here, only its mark. So nothing of it can be found in the records, in a question or in a fault.
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { plainAddress, SIGN_IN, type LogPerson } from '@madav-hr-management-v1/shared';
import type { KeptCompany, Within } from './companies.ts';
import { putToAccount, type EmailToSend } from './emails.ts';
import type { Ask } from './faults.ts';
import { HOLDS } from './holds.ts';
import { actingIn } from './log.ts';
import { nameNow, type Named } from './named.ts';
import { lockFirst } from './settings.ts';
import type { Together } from './together.ts';

/** What came of asking for a code. It says the same for an address nobody has an account for. */
export type AskedCode = { state: 'sent'; /** So many milliseconds until this browser may ask again. */ again: number; /** It was too soon: no other was sent, and the one before still holds. */ before?: true } | { state: 'waits'; /** So many milliseconds nothing is sent for this address. */ left: number };
/** What came of a code that was tried. */
export type TriedCode = { state: 'signed-in'; until: Date } | { state: 'wrong' | 'over' | 'second' } | { state: 'waits'; left: number };

/** Who is signed in. */
export interface KeptSession {
  account: string;
  /** Undefined: they have several, and have not chosen yet. */
  company?: string;
  /** All companies the account may enter. */
  companies: string[];
  /** They have an invitation to set up a company that holds. */
  setsUp?: true;
}

export interface CodeToTry {
  /** The marks of the key this browser carries, and of the code with it. */
  browser: Buffer;
  code: Buffer;
  /** The mark of the new sign-in, and of the new key this browser gets with it. */
  session: Buffer;
  newBrowser: Buffer;
  /** The mark of the sign-in this browser had until now. It ends. */
  before?: Buffer;
  /** So long it holds, in milliseconds. */
  stays: number;
  /** The mark of another code, and the email with it, for the case that two are needed. */
  second: { code: Buffer; email: (to: string) => EmailToSend };
  /** The email that tells the person of five wrong codes. */
  waits: (to: string) => EmailToSend;
}

export interface SignInRecords {
  /**
   * Somebody asks for a code. `email` is put on the list only where the address has an account that may enter a company, or set one up.
   * `invitation`: the mark of one they came with. Where it holds and is for this address, they take it up.
   */
  ask(question: { address: string; browser: Buffer; code: Buffer; email: EmailToSend; invitation?: Buffer }): Promise<AskedCode>;
  /** Whether this browser has a code that still holds. */
  asked(browser: Buffer): Promise<boolean>;
  /** Tries a code. It signs in, counts a wrong one, and ends the code it was: in one go, whichever copy of the app is asked. */
  try(code: CodeToTry): Promise<TriedCode>;
  /** Who is signed in with this key. Undefined: nobody. */
  read(session: Buffer): Promise<KeptSession | undefined>;
  /** Goes into one of their companies. False: it is none of theirs, or nobody is signed in with this key. */
  choose(session: Buffer, company: string): Promise<boolean>;
  /** Ends this sign-in. */
  out(session: Buffer): Promise<void>;
  /** Ends every sign-in of the account that is signed in with this key. */
  outEverywhere(session: Buffer): Promise<void>;
  /** Takes out what has run out. */
  clean(): Promise<void>;
}

/**
 * What came of letting somebody in. It speaks of this company alone: whether anybody had an account with that address before is not its to know, and nothing says it.
 * `there-already`: the address, or the person, has an entry here that holds. `has-left`: it has one that is over, and that stays so. Coming back is a step of its own.
 */
export type LetIn = 'let-in' | 'there-already' | 'has-left';

/** What a company can ask about who may enter it. */
export interface EntryRecords {
  /** The person of this company the account belongs to. Undefined: none, or one who has left. */
  readEntry(account: string): Promise<LogPerson | undefined>;
  /** Lets somebody in who signs in with this address, with its line in the log. `who`: whoever does it. How a step does more in the same act: docs/reference/signing-in.md. */
  admit(person: LogPerson, address: string, who: LogPerson): Promise<LetIn>;
  /** The same without a line, for older checks alone. No program of ours asks it: apps/server/test/setting-up.test.ts holds that. */
  letIn(person: LogPerson, address: string): Promise<LetIn>;
  /**
   * The mark that somebody has left: from now on they get no code for this company, and whoever is signed in to it as them is out in the same moment.
   * Its line stands in the log. `first-person`: they look after the company, and have to hand that over first. Nothing was done then, as where nobody is there with an entry that holds.
   */
  dismiss(person: string, who: LogPerson): Promise<Ended['how']>;
  /** The same without a line, for older checks alone. */
  endEntry(person: string): Promise<Ended['how']>;
}

// Any number, as long as it stays the same: with the mark of an address it is the lock for all that is asked and tried for it.
const ADDRESS_LOCK = 2;
/** All browsers together that are not known for an address. */
const OTHERS = Buffer.alloc(0);
/** Whether this account has an invitation to set up a company that holds. It has to be named. */
const setsUp = async (ask: Ask, account: string): Promise<boolean> => (await ask(`select from company_invitation where account = $1 and ${HOLDS} limit 1`, [account])).length > 0;
const markOf = (address: string): Buffer => createHash('sha256').update(address).digest();
/**
 * In which heap the tries of a browser count. That table can be listed, so the mark of a known browser never stands in it: with that one its line in `known_browser` is found, and so the account.
 * What stands there is made of both marks, and leads back to neither.
 */
const heapOf = (known: boolean, browser: Buffer, address: Buffer): Buffer => (known ? createHash('sha256').update('tries').update(browser).update(address).digest() : OTHERS);
/** So many milliseconds, as PostgreSQL adds them to a time. */
const span = (value: string) => `make_interval(secs => ${value}::float8 / 1000)`;

interface Tries { wrong: number; codes: number; left: number | null; codesLeft: number }

/** One after the other for each address, in every copy of the app: whoever is second sees what the first has done. */
async function begins(ask: Ask, address: Buffer, browser: Buffer): Promise<Tries> {
  const [is] = await ask<Tries>(`select case when wrong_since > now() - ${span('$3')} then wrong else 0 end as wrong, case when codes_since > now() - ${span('$4')} then codes else 0 end as codes,
      (extract(epoch from waits_until - now()) * 1000)::float8 as left, (extract(epoch from codes_since - now()) * 1000)::float8 + $4 as "codesLeft"
    from sign_in_tries where address = $1 and browser = $2`, [address, browser, SIGN_IN.counts, SIGN_IN.waits]);
  return is ?? { wrong: 0, codes: 0, left: null, codesLeft: 0 };
}
const lockAddress = (ask: Ask, address: Buffer) => ask("select pg_advisory_xact_lock(hashtextextended(encode($1, 'hex'), $2))", [address, ADDRESS_LOCK]);

/** The quarter of an hour it is now. */
const QUARTER = "date_bin('15 minutes', now(), timestamptz '2000-01-01')";

export function signInRecords(ask: Ask, within: Within, together: Together): SignInRecords {
  const companiesOf = async (from: Ask, account: string) => (await from<{ company: string }>('select company from account_company where account = $1 order by company', [account])).map(({ company }) => company);
  const read = (session: Buffer): Promise<KeptSession | undefined> => together({ session }, async (own) => {
    const [is] = await own<{ account: string; company: string | null }>('select account, company from session where mark = $1 and until > now()', [session]);
    if (!is) return undefined;
    await nameNow(own, { account: is.account });
    // In this order: whoever makes their company between the two questions has it in the second one. The other way round they would have neither, and be nobody for a moment.
    const may = await setsUp(own, is.account);
    const companies = await companiesOf(own, is.account);
    // Somebody who may enter no company any more, and has none to set up, is nobody here.
    return companies.length || may ? { account: is.account, companies, ...(may && { setsUp: true as const }), ...(is.company !== null && { company: is.company }) } : undefined;
  });
  const inside = (named: Named) => naming(within, named);
  /** The person as the log keeps them, within their company. */
  const personOf = async (own: Ask, account: string): Promise<LogPerson | undefined> => (await own<LogPerson>('select person as id, name from entry where account = $1 and ended is null', [account]))[0];
  /** Ends the sign-ins of an account to one company, with its line there. `all`: and every other one it has, wherever it is by now. */
  const endIn = (company: string, account: string, all = false) => actingIn(inside({ account }), company)((who: LogPerson | undefined) => who && { kind: 'signed-out-everywhere', who }, async (own) => {
    const who = await personOf(own, account);
    await own('delete from session where account = $1 and ($3 or company = $2)', [account, company, all]);
    return who;
  });

  return {
    ask: ({ address: typed, browser, code, email, invitation }) => together({ address: plainAddress(typed), browser, invitation }, async (own) => {
      const address = plainAddress(typed);
      const mark = markOf(address);
      await lockAddress(own, mark);
      // An invitation that holds, for this very address. Its account is made now: nobody gets in with it before a code from that mailbox was typed.
      const [invited] = invitation ? await own(`select from company_invitation where mark = $1 and address = $2 and ${HOLDS}`, [invitation, address]) : [];
      if (invited) await own('insert into account (address) values ($1) on conflict do nothing', [address]);
      const has = (await own<{ id: string }>('select id from account where address = $1', [address]))[0]?.id;
      const id = randomUUID();
      await nameNow(own, { account: has, browser, email: id, invitation });
      if (invited) await own('update company_invitation set account = $2 where mark = $1 and account is null', [invitation, has]);
      const [found] = await own<{ may: boolean; known: boolean }>(`select exists (select from account_company where account = $1) or exists (select from company_invitation where account = $1 and ${HOLDS}) as may, exists (select from known_browser where mark = $2 and account = $1) as known`, [has, browser]);
      // Who may enter no company, and set none up, is as somebody who was never there.
      const account = has !== undefined && found?.may ? has : null;
      const known = account !== null && found?.known === true;
      const whose = heapOf(known, browser, mark);
      const { codes, left, codesLeft } = await begins(own, mark, whose);
      const [before] = await own<{ again: number }>(`select (extract(epoch from asked - now()) * 1000)::float8 + $3 as again from sign_in where browser = $1 and address = $2`, [browser, mark, SIGN_IN.pause]);
      if (left !== null && left > 0) return { state: 'waits', left };
      // Too soon: the code that was sent still holds, and no other is sent.
      if (before && before.again > 0) return { state: 'sent', again: before.again, before: true };
      if (codes >= SIGN_IN.codes) return { state: 'waits', left: codesLeft };
      await own(`insert into sign_in_tries (address, browser, codes) values ($1, $2, 1) on conflict (address, browser) do update set codes = $3,
        codes_since = case when $3 = 1 then now() else sign_in_tries.codes_since end, waits_until = null`, [mark, whose, codes + 1]);
      // The newest alone counts: it takes the place of the one before.
      await own(`insert into sign_in (browser, address, account, code, known) values ($1, $2, $3, $4, $5)
        on conflict (browser) do update set address = $2, account = $3, code = $4, known = $5, second = false, asked = now()`, [browser, mark, account, code, known]);
      if (account !== null) await putToAccount(own, id, email);
      return { state: 'sent', again: SIGN_IN.pause };
    }),

    asked: (browser) => together({ browser }, async (own) => (await own(`select from sign_in where browser = $1 and asked > now() - ${span('$2')}`, [browser, SIGN_IN.holds])).length > 0),

    async try({ browser, code, session, newBrowser, before, stays, second, waits }) {
      const asked = await together({ browser }, async (own) => {
        const [is] = await own<{ address: Buffer; account: string | null }>('select address, account from sign_in where browser = $1', [browser]);
        if (is?.account != null) await nameNow(own, { account: is.account });
        return is && { ...is, companies: is.account === null ? [] : await companiesOf(own, is.account) };
      });
      if (!asked) return { state: 'over' };
      const { address, account, companies } = asked;
      // Everything this can need is named at the beginning. One email at most comes of it.
      const id = randomUUID();
      const named: Named = { account: account ?? undefined, session: before, browser, new_browser: newBrowser, email: id };
      interface Found { is: TriedCode; who?: LogPerson; went?: 'signed-in' | 'sign-in-waits' }

      const work = async (own: Ask): Promise<Found> => {
        await lockAddress(own, address);
        const [sent] = await own<{ code: Buffer; known: boolean; second: boolean }>(`select code, known, second from sign_in where browser = $1 and address = $2 and asked > now() - ${span('$3')} for update`, [browser, address, SIGN_IN.holds]);
        if (!sent) return { is: { state: 'over' } };
        const whose = heapOf(sent.known, browser, address);
        const { wrong, left } = await begins(own, address, whose);
        if (left !== null && left > 0) return { is: { state: 'waits', left } };
        // It is counted before it is looked at, and whoever comes at the same moment waits here. So never more are looked at than are counted.
        let many = 0;
        if (!sent.known) {
          const [all] = await own<{ wrong: number }>(`insert into sign_in_wrong (quarter, wrong) values (${QUARTER}, 1) on conflict (quarter) do update set wrong = sign_in_wrong.wrong + 1
            returning wrong + coalesce((select wrong from sign_in_wrong where quarter = ${QUARTER} - interval '15 minutes'), 0) as wrong`);
          many = (all?.wrong ?? 1) - 1;
        }
        const may = account === null ? [] : await companiesOf(own, account);
        const enters = may.length > 0 || (account !== null && await setsUp(own, account));
        const to = account === null ? undefined : (await own<{ address: string }>('select address from account where id = $1', [account]))[0]?.address;
        const right = timingSafeEqual(sent.code, code) && to !== undefined && enters;

        if (!right) {
          const last = wrong + 1 >= SIGN_IN.wrong;
          await own(`insert into sign_in_tries (address, browser, wrong) values ($1, $2, 1) on conflict (address, browser) do update set wrong = $3,
            wrong_since = case when $3 = 1 then now() else sign_in_tries.wrong_since end, waits_until = case when $4 then now() + ${span('$5')} end`, [address, whose, last ? 0 : wrong + 1, last, SIGN_IN.waits]);
          if (!last) return { is: { state: 'wrong' } };
          await own('delete from sign_in where browser = $1', [browser]);
          if (to !== undefined && enters) await putToAccount(own, id, waits(to));
          return { is: { state: 'waits', left: SIGN_IN.waits }, went: 'sign-in-waits', who: account === null || !companies.length ? undefined : await personOf(own, account) };
        }

        if (!sent.known) await own(`update sign_in_wrong set wrong = wrong - 1 where quarter = ${QUARTER} and wrong > 0`);
        if (!sent.known && !sent.second && many >= SIGN_IN.many) {
          await own('update sign_in set code = $2, second = true, asked = now() where browser = $1', [browser, second.code]);
          await putToAccount(own, id, second.email(to));
          return { is: { state: 'second' } };
        }
        // PostgreSQL looks at it itself, and lets the sign-in begin with it alone. That uses it up: whoever tries it at the same moment finds none.
        await own("update sign_in set used = encode($2, 'hex') where browser = $1", [browser, code]);
        if (sent.known) await own('delete from sign_in_tries where address = $1 and browser = $2', [address, whose]);
        if (before) await own('delete from session where mark = $1', [before]);
        // Somebody with one company is in it at once. Who has several chooses first.
        const company = may.length === 1 && may[0] === companies[0] ? may[0] : undefined;
        const [made] = await own<{ until: Date }>(`insert into session (mark, account, company, until) values ($1, $2, $3, now() + ${span('$4')}) returning until`, [session, account, company, stays]);
        if (!made) throw new Error('PostgreSQL does not say until when the sign-in holds.');
        // The browser gets a new key, for every account it is known for. The old one is worth nothing any more.
        const known = await own<{ account: string; since: Date }>('delete from known_browser where mark = $1 returning account, since', [browser]);
        for (const one of known) if (one.account !== account) await own('insert into known_browser (mark, account, since) values ($1, $2, $3)', [newBrowser, one.account, one.since]);
        await own('insert into known_browser (mark, account) values ($1, $2)', [newBrowser, account]);
        return { is: { state: 'signed-in', until: made.until }, ...(company !== undefined && account !== null && { went: 'signed-in', who: await personOf(own, account) }) };
      };

      const [first, ...others] = companies;
      if (first === undefined) return (await together(named, work)).is;
      // Within the company, so that its log has the line when it was done, and only then.
      const { is, went } = await actingIn(inside(named), first)(({ went: kind, who }: Found) => (kind && who ? (kind === 'signed-in' ? { kind, who } : { kind, forWhom: who }) : undefined), work);
      // The wait stands in the log of every company the person belongs to.
      if (went === 'sign-in-waits') for (const company of others) await actingIn(within, company)((who: LogPerson | undefined) => who && { kind: 'sign-in-waits', forWhom: who }, (own) => personOf(own, account ?? ''));
      return is;
    },

    read,

    choose: (session, company) => actingIn(inside({ session }), company)((found: { who?: LogPerson; new?: boolean }) => (found.who && found.new ? { kind: 'signed-in', who: found.who } : undefined), async (own) => {
      const [is] = await own<{ account: string; company: string | null }>('select account, company from session where mark = $1 and until > now() for update', [session]);
      const who = is && await personOf(own, is.account);
      if (!is || !who) return {};
      if (is.company !== company) await own('update session set company = $2 where mark = $1', [session, company]);
      return { who, new: is.company !== company };
    }).then(({ who }) => who !== undefined),

    async out(session) {
      const is = await read(session);
      if (is?.company === undefined) { await together({ session }, (own) => own('delete from session where mark = $1', [session])); return; }
      await actingIn(inside({ session }), is.company)((who: LogPerson | undefined) => who && { kind: 'signed-out', who }, async (own) => {
        const gone = await own('delete from session where mark = $1 returning mark', [session]);
        return gone.length ? personOf(own, is.account) : undefined;
      });
    },

    async outEverywhere(session) {
      const is = await read(session);
      if (!is) return;
      const here = is.company ?? is.companies[0];
      const signedIn = (await together({ account: is.account }, (own) => own<{ company: string }>('select distinct company from session where account = $1 and company is not null', [is.account]))).map(({ company }) => company);
      // Each company has its line, together with the end of the sign-ins there. The own one comes last, so that whoever it breaks off for can press again.
      // It ends whatever is left: also one that goes over to another company at this very moment.
      for (const company of signedIn) if (company !== here) await endIn(company, is.account);
      if (here !== undefined) await endIn(here, is.account, true);
      // Whoever is still setting up their company has none whose log could say it.
      else await together({ account: is.account }, (own) => own('delete from session where account = $1', [is.account]));
    },

    async clean() {
      // These show nobody a list. So nothing is said of which lines go: PostgreSQL lets go those that have run out, and no other.
      for (const table of ['session', 'sign_in', 'known_browser', 'company_invitation']) await ask(`delete from ${table}`);
      await ask(`delete from sign_in_tries where greatest(wrong_since, codes_since, waits_until) < now() - ${span('$1')}`, [SIGN_IN.counts]);
      await ask(`delete from sign_in_wrong where quarter < now() - ${span('$1')}`, [SIGN_IN.counts]);
    },
  };
}

/** Whoever does this is not signed in to this company any more. Nothing of it was done. */
export class SignedOutFault extends Error { override name = 'SignedOutFault'; }

/**
 * The same, for what somebody who is signed in does: their sign-in has to hold at the very end, and not only when they asked.
 * Whoever signs out at the same moment waits until this is done, or it finds that they are out.
 */
export const asSignedIn = (within: Within, session: Buffer): Within => (company, work, named) => within(company, async (ask) => {
  const holds = await ask('select from session where mark = $1 and company = $2 and until > now() for share', [session, company]);
  if (!holds.length) throw new SignedOutFault('Whoever does this is not signed in to this company any more.');
  return work(ask);
}, { ...named, session });

/** The same work for one company, in which these are named too. */
export const naming = (within: Within, named: Named): Within => (company, work) => within(company, work, named);

/** Lets somebody in. It is a part of an act, like `putEmail`, and its work has to name the address: `naming(within, { address })`. Otherwise PostgreSQL refuses it. */
export async function letIn(ask: Ask, company: KeptCompany['id'], { id, name }: LogPerson, typed: string): Promise<LetIn> {
  const address = plainAddress(typed);
  // Whoever closes a place, a team or a legal company, and moves its people, is waited for. So nobody comes in between who it has to move and its closing, and is missed.
  await lockFirst(ask);
  await ask('insert into account (address) values ($1) on conflict do nothing', [address]);
  const made = await ask('insert into entry (company, person, account, name) select $1, $2, id, $3 from account where address = $4 on conflict do nothing returning person', [company, id, name, address]);
  if (made.length) return 'let-in';
  const [is] = await ask<{ holds: boolean }>('select bool_or(ended is null) as holds from entry where person = $1 or account = (select id from account where address = $2)', [id, address]);
  return is?.holds ? 'there-already' : 'has-left';
}

interface Ended { how: 'ended' | 'not-there' | 'first-person'; gone?: LogPerson }
async function end(ask: Ask, person: string): Promise<Ended> {
  // Nobody is left without a first person. Whoever hands that over at this moment waits, or is waited for.
  if (await lockFirst(ask) === person) return { how: 'first-person' };
  const [gone] = await ask<LogPerson>('update entry set ended = now() where person = $1 and ended is null returning person as id, name', [person]);
  return gone ? { how: 'ended', gone } : { how: 'not-there' };
}

export const entryRecords = (within: Within, company: string): EntryRecords => ({
  readEntry: (account) => within(company, async (ask) => (await ask<LogPerson>('select person as id, name from entry where account = $1 and ended is null', [account]))[0]),
  admit: (person, address, who) => actingIn(naming(within, { address: plainAddress(address) }), company)((how: LetIn) => (how === 'let-in' ? { kind: 'let-in', who, forWhom: person } : undefined), (ask) => letIn(ask, company, person, address)),
  letIn: (person, address) => naming(within, { address: plainAddress(address) })(company, (ask) => letIn(ask, company, person, address)),
  dismiss: (person, who) => actingIn(within, company)(({ gone }: Ended) => gone && { kind: 'entry-ended', who, forWhom: gone }, (ask) => end(ask, person)).then(({ how }) => how),
  endEntry: (person) => within(company, (ask) => end(ask, person)).then(({ how }) => how),
});
