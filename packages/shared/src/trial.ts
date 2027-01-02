// The trial version, and the door that says which version runs: docs/reference/online.md.
import type { LogPerson } from './log.ts';

/** Says which commit the app was built from, and nothing else. A machine asks it after an update. */
export const VERSION_PATH = '/api/version';
/** `commit` is "unknown" where nobody has said it, such as on a computer of one's own. */
export interface VersionAnswer { commit: string }

/** In the trial version alone: who one can be there, and which day it is. The real app has none of these doors. */
export const TRIAL_PATH = '/api/trial';
export const TRIAL_PERSON_PATH = '/api/trial/person';
export const TRIAL_DAY_PATH = '/api/trial/day';
/** Where a person opens it. */
export const TRIAL_ADDRESS = '/trial';
/** The name of the mark in the page that the server of the trial version hands out. Without it the page is the real one, and asks none of these doors. */
export const TRIAL_MARK = 'madav-trial';
/** The farthest the day goes forward: ten years. */
export const TRIAL_DAYS = 3650;

export type TrialAnswer = {
  state: 'trial';
  /** Everybody one can be: all of them are made up. */
  people: (LogPerson & { company: { id: string; name: string } })[];
  /** The key of the one this browser is now. */
  me?: string;
  /** What time it is for the app, and by how many days that is ahead of the clock. */
  now: string;
  ahead: number;
} | { state: 'away' };

export function isTrialAnswer(value: unknown): value is TrialAnswer {
  const all = value as Partial<Extract<TrialAnswer, { state: 'trial' }>> | { state: 'away' } | null | undefined;
  if (all?.state === 'away') return true;
  return all?.state === 'trial' && Array.isArray(all.people) && typeof all.now === 'string' && !Number.isNaN(Date.parse(all.now)) && Number.isSafeInteger(all.ahead);
}

/** The one value in what was sent, when it is there alone. */
const only = (value: unknown, name: string): unknown => (typeof value === 'object' && value !== null && Object.keys(value).join() === name ? (value as Record<string, unknown>)[name] : undefined);
/** The key of a person, or null for nobody. Undefined: something else was sent. */
export const trialPersonOf = (value: unknown): string | null | undefined => {
  const id = only(value, 'person');
  return id === null || typeof id === 'string' ? id : undefined;
};
/** By how many days the day is to be ahead. Undefined: something else was sent. */
export const trialDayOf = (value: unknown): number | undefined => {
  const ahead = only(value, 'ahead');
  return Number.isSafeInteger(ahead) && Number(ahead) >= 0 && Number(ahead) <= TRIAL_DAYS ? Number(ahead) : undefined;
};
