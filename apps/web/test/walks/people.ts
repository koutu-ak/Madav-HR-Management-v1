// Signing in for a walk that is about something else. How a person does it on the page has its own walk: sign-in.walk.ts.
import { COMPANY_HEADER, LOG_KEEP_PATH, PERSON_HEADER, SIGN_IN_CODE_PATH, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, TRIAL_EMAILS_PATH, type TrialEmailsAnswer, type WhoAnswer } from '@madav-hr-management-v1/shared';
import { request as anew, type APIRequestContext, type BrowserContext } from '@playwright/test';

/** The code of the newest email to this address, from the page of the trial emails. */
export async function codeFor(request: APIRequestContext, at: string, address: string): Promise<string> {
  for (let turn = 0; turn < 100; turn += 1) {
    const answer = await (await request.get(at + TRIAL_EMAILS_PATH)).json() as TrialEmailsAnswer;
    const code = answer.state === 'emails' ? /^\d{6}$/m.exec(answer.emails.find(({ to, kind }) => to === address && kind === 'sign-in-code')?.content?.text ?? '')?.[0] : undefined;
    if (code) return code;
    await new Promise((next) => { setTimeout(next, 50); });
  }
  throw new Error(`No code came for ${address}.`);
}

/** The browser of this walk is signed in as this made-up person from now on. */
export async function signInAs({ request }: BrowserContext, at: string, address: string): Promise<void> {
  const headers = { origin: at };
  await request.post(at + SIGN_IN_CODE_PATH, { headers, data: { address } });
  const tried = await request.post(at + SIGN_IN_PATH, { headers, data: { code: await codeFor(request, at, address), own: false } });
  const { state } = await tried.json() as { state: string };
  if (state !== 'signed-in') throw new Error(`${address} was not signed in: ${state}`);
}

type SignedIn = Extract<WhoAnswer, { state: 'signed-in' }>;
/** Somebody in a browser of their own. Each thing they do says which company their page shows and for whom it was made, as a page does. */
async function beside(at: string, address: string) {
  const request = await anew.newContext();
  await signInAs({ request } as BrowserContext, at, address);
  const look = async () => await (await request.get(at + SIGN_IN_PATH)).json() as SignedIn;
  let is = await look();
  /** As whom they are in each company. It stays the same, so it is asked once. */
  const known = new Map<string | undefined, SignedIn>([[is.company?.id, is]]);
  const change = async (path: string, data: object) => {
    const answer = await request.put(at + path, { headers: { origin: at, [PERSON_HEADER]: is.person ?? is.who, ...(is.company && { [COMPANY_HEADER]: is.company.id }) }, data });
    if (!answer.ok()) throw new Error(`${address} could not do it: ${answer.status()}`);
  };
  return {
    companies: is.companies, company: is.company, change,
    async goesInto(company: string | undefined) {
      await change(SIGN_IN_COMPANY_PATH, { company });
      is = known.get(company) ?? await look();
      known.set(company, is);
    },
    leaves: () => request.dispose(),
  };
}

/** Eli, who works for both companies, goes into each of them so many times. Each time is a line in the log there. */
export async function goesOver(at: string, times: number): Promise<void> {
  const eli = await beside(at, 'eli@example.com');
  for (let i = 0; i < times * 2; i += 1) await eli.goesInto(eli.companies[i % 2]?.id);
  await eli.leaves();
}

/** One after the other, so many times each: Eli goes into the first company, and Amina changes how long its log is kept. */
export async function bothAct(at: string, times: number): Promise<void> {
  const [eli, amina] = [await beside(at, 'eli@example.com'), await beside(at, 'amina@example.com')];
  const other = eli.companies.find(({ id }) => id !== amina.company?.id);
  for (let i = 0; i < times; i += 1) {
    for (const one of [amina.company, other]) await eli.goesInto(one?.id);
    // The last time it gets longer, which counts at once: then the page has no word of its own about it.
    await amina.change(LOG_KEEP_PATH, { months: (times - i) % 2 ? 60 : 36 });
  }
  await eli.leaves();
  await amina.leaves();
}
