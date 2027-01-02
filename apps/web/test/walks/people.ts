// Signing in for a walk that is about something else. How a person does it on the page has its own walk: sign-in.walk.ts.
import { COMPANY_HEADER, LOG_KEEP_PATH, SIGN_IN_CODE_PATH, SIGN_IN_COMPANY_PATH, SIGN_IN_PATH, TRIAL_EMAILS_PATH, type TrialEmailsAnswer, type WhoAnswer } from '@madav-hr-management-v1/shared';
import { request as anew, type APIRequestContext, type APIResponse, type BrowserContext } from '@playwright/test';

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
/** Somebody in a browser of their own, and the companies they may enter. */
async function beside(at: string, address: string) {
  const request = await anew.newContext();
  await signInAs({ request } as BrowserContext, at, address);
  const { company, companies } = await (await request.get(at + SIGN_IN_PATH)).json() as SignedIn;
  const done = async (answer: Promise<APIResponse>) => { if (!(await answer).ok()) throw new Error(`${address} could not do it: ${(await answer).status()}`); };
  return { request, company, companies, done };
}

/** Eli, who works for both companies, goes into each of them so many times. Each time is a line in the log there. */
export async function goesOver(at: string, times: number): Promise<void> {
  const { request, companies, done } = await beside(at, 'eli@example.com');
  for (let i = 0; i < times * 2; i += 1) await done(request.put(at + SIGN_IN_COMPANY_PATH, { headers: { origin: at }, data: { company: companies[i % 2]?.id } }));
  await request.dispose();
}

/** One after the other, so many times each: Eli goes into the first company, and Amina changes how long its log is kept. */
export async function bothAct(at: string, times: number): Promise<void> {
  const [eli, amina] = [await beside(at, 'eli@example.com'), await beside(at, 'amina@example.com')];
  const [own, other] = [...eli.companies].sort((a, b) => Number(b.id === amina.company?.id) - Number(a.id === amina.company?.id));
  for (let i = 0; i < times; i += 1) {
    for (const one of [own, other]) await eli.done(eli.request.put(at + SIGN_IN_COMPANY_PATH, { headers: { origin: at }, data: { company: one?.id } }));
    // The last time it gets longer, which counts at once: then the page has no word of its own about it.
    await amina.done(amina.request.put(at + LOG_KEEP_PATH, { headers: { origin: at, [COMPANY_HEADER]: own?.id ?? '' }, data: { months: (times - i) % 2 ? 60 : 36 } }));
  }
  await eli.request.dispose();
  await amina.request.dispose();
}
