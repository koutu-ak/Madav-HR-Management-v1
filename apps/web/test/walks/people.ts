// Signing in for a walk that is about something else. How a person does it on the page has its own walk: sign-in.walk.ts.
import { SIGN_IN_CODE_PATH, SIGN_IN_PATH, TRIAL_EMAILS_PATH, type TrialEmailsAnswer } from '@madav-hr-management-v1/shared';
import type { APIRequestContext, BrowserContext } from '@playwright/test';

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
