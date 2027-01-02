// The emails of the app: their kinds, what each one says, and what the page for trial emails gets. How a step sends one: docs/reference/emails.md.
import type { AlarmKind } from './faults.ts';
import { monthsInWords } from './months.ts';
import { language, wording } from './wording.ts';

// ── The kinds ──

export interface KindOfEmail {
  /**
   * The app died, or the line was cut, in the very moment of sending. Nobody knows then whether the email went out, and the service for emails cannot tell a second one from the first.
   * `again`: twice is better than never. `leave`: never is better than twice.
   */
  inDoubt: 'again' | 'leave';
}

/** The kinds of email. A step adds its own here, and what it says to `letters`. */
export const emailKinds = {
  /** Somebody looks whether sending works. A second one would say that it does not. */
  test: { inDoubt: 'leave' },
  alarm: { inDoubt: 'again' },
  /** The owner of a company hears that its log will be kept for a shorter time. */
  'log-keep-shorter': { inDoubt: 'again' },
  /** The code to sign in with. Twice it is the same code. */
  'sign-in-code': { inDoubt: 'again' },
  /** Five wrong codes were typed for this address. */
  'sign-in-waits': { inDoubt: 'again' },
  /** Somebody can set up their company. Twice it is the same link. */
  'company-invited': { inDoubt: 'again' },
} as const satisfies Record<string, KindOfEmail>;

export type EmailKind = keyof typeof emailKinds;
export const isEmailKind = (value: unknown): value is EmailKind => typeof value === 'string' && Object.hasOwn(emailKinds, value);

/** How an email is. `in-doubt`: nobody knows whether it went out, and it is not tried again. `given-up`: it was tried for a day. */
export const emailStates = ['waiting', 'sent', 'no-such-address', 'given-up', 'in-doubt'] as const;
export type EmailState = (typeof emailStates)[number];

/** Whether an email can be sent there at all: one name, one place, and nothing a program could read as more than that. Whether somebody has it, only sending tells. */
export const isEmailAddress = (value: unknown): value is string => typeof value === 'string' && value.length <= 254
  && /^[^\s@<>()[\]\\,;:"\p{C}]{1,64}@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(value);

// ── What an email says ──

/** What an email says, before it has its look. Every kind is made of these, and the look is the same for all. */
export interface Letter {
  /** What stands in the list of an email program. It never holds a code: that can be read on a locked phone. */
  subject: string;
  /** A short phrase that ends in a full stop. */
  title: string;
  lines: string[];
  /** A code to type in. */
  code?: string;
  /** One thing to press. */
  link?: { words: string; address: string };
}

// Who reads an email can be anywhere, so the time says which clock it goes by.
const clock = new Intl.DateTimeFormat(language.code, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });
const calendar = new Intl.DateTimeFormat(language.code, { dateStyle: 'long', timeZone: 'UTC' });

/** What each kind of email says. The words stand in `wording.email`. */
export const letters = {
  test: (when: Date): Letter => {
    const { subject, title, line } = wording.email.test;
    return { subject, title, lines: [line(clock.format(when))] };
  },
  alarm: ({ kind, place, since }: { kind: AlarmKind; place: string; since: Date }): Letter => {
    const { subject, title, since: words, where } = wording.email.alarm;
    const what = wording.watch.alarm[kind];
    const places: Record<string, string> = wording.watch.place;
    return { subject: subject(what), title, lines: [what, words(clock.format(since), Object.hasOwn(places, place) ? places[place] ?? place : place), where] };
  },
  'log-keep-shorter': ({ who, months, before, from }: { who: string; months: number; before: number; from: Date }): Letter => {
    const { subject, title, line, until } = wording.email.logKeepShorter;
    return { subject, title, lines: [line(who, monthsInWords(months), monthsInWords(before)), until(calendar.format(from))] };
  },
  'sign-in-code': ({ code, until, second }: { code: string; until: Date; second?: boolean }): Letter => {
    const { subject, title, line, second: again, holds, notYou } = wording.email.signInCode;
    return { subject, title, lines: [second ? again : line, holds(clock.format(until)), notYou], code };
  },
  'sign-in-waits': ({ until }: { until: Date }): Letter => {
    const { subject, title, line, waits, notYou } = wording.email.signInWaits;
    return { subject, title, lines: [line, waits(clock.format(until)), notYou] };
  },
  'company-invited': ({ link, until }: { link: string; until: Date }): Letter => {
    const { subject, title, line, press, holds, notYou } = wording.email.companyInvited;
    return { subject, title, lines: [line, holds(calendar.format(until)), notYou], link: { words: press, address: link } };
  },
} satisfies Record<EmailKind, (...about: never[]) => Letter>;

// ── The page for trial emails ──

/** Where the page gets them, and where it asks for a test email. Without the setting for trial emails nothing is there. Its name does not begin as the doors of the trial version, which the real app has not got at all. */
export const TRIAL_EMAILS_PATH = '/api/emails';
/** Where a person opens it. It is no place of the menu. */
export const TRIAL_EMAILS_ADDRESS = '/trial-emails';
/** So many are shown, the newest. */
export const TRIAL_EMAILS = 20;

/** An email as it is sent. */
export interface EmailContent { subject: string; text: string; html: string }
/** In `html` the logo stands under this name. Who sends the email puts the picture beside it, and the page shows its own. */
export const EMAIL_LOGO = 'madav-logo';

export interface TrialEmail {
  /** Tells one from another on the page. It is made from the key of the email, and does not give that away. */
  mark: string;
  kind: EmailKind | 'unknown';
  to: string;
  state: EmailState;
  asked: string;
  ended?: string;
  content?: EmailContent;
}

export type TrialEmailsAnswer = {
  state: 'emails';
  /** The newest first. */
  emails: TrialEmail[];
  /** How many still wait, in all. */
  waiting: number;
} | { state: 'away' };

export function isTrialEmailsAnswer(value: unknown): value is TrialEmailsAnswer {
  const all = value as Partial<Extract<TrialEmailsAnswer, { state: 'emails' }>> | { state: 'away' } | null | undefined;
  return all?.state === 'away' || (all?.state === 'emails' && Array.isArray(all.emails) && typeof all.waiting === 'number');
}

/** The test email stands on the list, or nobody knows whether it does. */
export type TestEmailAnswer = { state: 'asked' | 'unknown' };
export const isTestEmailAnswer = (value: unknown): value is TestEmailAnswer => ['asked', 'unknown'].includes(String((value as { state?: unknown } | null | undefined)?.state));
