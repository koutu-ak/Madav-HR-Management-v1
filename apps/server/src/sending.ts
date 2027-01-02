// The one door for the way of sending emails. A service for emails adds its way here, and nothing else of the app changes: docs/reference/emails.md.
import type { EmailContent } from '@madav-hr-management-v1/shared';
import type { emailLogo } from './email-form.ts';

export interface EmailOut {
  /** One for each email, and the same at every try. The service gets it, so that it can tell a second try from a second email. */
  key: string;
  to: string;
  content: EmailContent;
  /** The pictures that stand in the email, by "cid:" and their name. */
  pictures: ReturnType<typeof emailLogo>[];
}

export interface Way {
  /** So long after the first try the service knows the key of an email, in milliseconds: what comes a second time with it is not delivered again. 0: it knows none. */
  keepsKeys: number;
  /** What an email says stays on the list, for the page of the trial. It shows what stands there, and nothing is sent without it. */
  keeps?: true;
  /**
   * Hands an email on. "taken": the service has it now. "no-such-address": nobody is there.
   * It throws `NotTaken` where it is sure that the email did not go out. After any other fault nobody knows.
   */
  send(email: EmailOut, signal: AbortSignal): Promise<'taken' | 'no-such-address'>;
}

/** The email did not go out, and that is sure: the service has refused it, or was never reached. */
export class NotTaken extends Error {}

/** In the trial nobody lives under this name, wherever it is: for trying what happens then. */
const NOBODY = 'nobody@';

/** Trial emails: nothing leaves the app. They stand on a page of it, where the setting for that is on. */
export const trialWay: Way = { keepsKeys: Infinity, keeps: true, send: async ({ to }) => (to.toLowerCase().startsWith(NOBODY) ? 'no-such-address' : 'taken') };

/** Said when the trial version is to send emails in any other way. */
export const NOT_THIS_WAY = 'The setting TRIAL is "on", and EMAIL_WAY names another way than "trial". In the trial version no email ever leaves the app. Set EMAIL_WAY to "trial", or take TRIAL out.';

/** The ways there are, by what the setting EMAIL_WAY says. */
export const ways = { trial: trialWay } satisfies Record<string, Way>;
export type WayName = keyof typeof ways;
