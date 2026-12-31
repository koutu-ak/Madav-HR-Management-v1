// The form of what the server and the page send each other.

/** Where the page asks for the greeting. */
export const GREETING_PATH = '/api/greeting';

/** The greeting as the records hold it, or the plain fact that the records cannot be reached. */
export type GreetingAnswer = { state: 'greeting'; greeting: string } | { state: 'away' };

/** What comes over the network is looked at before it is believed. */
export function isGreetingAnswer(value: unknown): value is GreetingAnswer {
  if (typeof value !== 'object' || value === null || !('state' in value)) return false;
  if (value.state === 'away') return true;
  return value.state === 'greeting' && 'greeting' in value && typeof value.greeting === 'string';
}
