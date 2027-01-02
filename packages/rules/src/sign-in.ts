import { SIGN_IN, type AskedCodeAnswer, type DoneAnswer, type LogPerson, type TriedCodeAnswer, type WhoAnswer } from '@madav-hr-management-v1/shared';

type Report = (fault: unknown) => void;

/** What the rules need to know of somebody who is signed in. */
export interface SignedIn {
  /** Tells this account from another, and does not give its key away. */
  who: string;
  company?: string;
  companies: string[];
  /** They have an invitation to set up a company that holds. */
  setsUp?: true;
  /** Whether they are its first person. */
  first?(): Promise<boolean>;
  /** As whom, in the company they have chosen. */
  person(): Promise<LogPerson | undefined>;
}

/** So long somebody stays signed in, in milliseconds. Only on a device they call their own it is long. */
export const staysFor = (own: boolean): number => (own ? SIGN_IN.staysOwn : SIGN_IN.stays);

const minutes = (left: number): number => Math.max(1, Math.ceil(left / 60_000));

/** What is said after somebody asked for a code. It never says whether anybody has an account with that address. */
export async function answerAskedCode(ask: () => Promise<{ state: 'sent'; again: number; before?: true } | { state: 'waits'; left: number }>, report: Report): Promise<AskedCodeAnswer> {
  try {
    const asked = await ask();
    return asked.state === 'sent' ? { state: 'sent', again: Math.ceil(asked.again / 1000), ...(asked.before && { before: true as const }) } : { state: 'waits', minutes: minutes(asked.left) };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}

/** What is said after a code was tried. When the records did not answer, nobody knows whether it was done, and the page asks who is signed in. */
export async function answerTriedCode(attempt: () => Promise<{ state: 'signed-in' | 'wrong' | 'over' | 'second' } | { state: 'waits'; left: number }>, report: Report): Promise<TriedCodeAnswer> {
  try {
    const tried = await attempt();
    return tried.state === 'waits' ? { state: 'waits', minutes: minutes(tried.left) } : { state: tried.state };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}

/** Says who is signed in, with the names of the companies they may enter. `nameOf` asks each company for its own name. */
export async function answerWho(who: () => Promise<SignedIn | undefined>, nameOf: (company: string) => Promise<string | undefined>, nobody: () => Promise<Omit<Extract<WhoAnswer, { state: 'nobody' }>, 'state'>>, report: Report): Promise<WhoAnswer> {
  try {
    const is = await who();
    if (!is) return { state: 'nobody', ...await nobody() };
    const companies: { id: string; name: string }[] = [];
    for (const id of is.companies) {
      const name = await nameOf(id);
      if (name !== undefined) companies.push({ id, name });
    }
    companies.sort((a, b) => (a.name < b.name ? -1 : 1));
    const company = companies.find(({ id }) => id === is.company);
    const person = company && await is.person();
    return { state: 'signed-in', who: is.who, companies, ...(is.setsUp && { setsUp: true as const }), ...(company && person && { company, person: person.id, name: person.name, ...(await is.first?.() && { first: true as const }) }) };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}

/** Chooses a company, or signs out. Undefined: there is no such company for them. */
export async function answerDone(work: () => Promise<boolean | void>, report: Report): Promise<DoneAnswer | undefined> {
  try { return await work() === false ? undefined : { state: 'done' }; } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}
