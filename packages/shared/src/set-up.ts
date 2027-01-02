// Setting up a company, its settings, and the list of what comes next: what the page and the server send each other. How it holds: docs/reference/setting-up.md.
import { isEmailAddress } from './emails.ts';
import { isDayForm, isNumberForm } from './forms.ts';
import type { LogPerson } from './log.ts';
import { plainAddress } from './sign-in.ts';

// ── The questions, and what is right as an answer ──

/** About how many people work there. */
export const companySizes = ['1-10', '11-50', '51-200', '201-500', 'more'] as const;
export type CompanySize = (typeof companySizes)[number];
/** The questions, in their order. */
export const setUpQuestions = ['name', 'country', 'size'] as const;
export type SetUpQuestion = (typeof setUpQuestions)[number];
/** So many days an invitation holds. PostgreSQL itself says the same. */
export const INVITATION_DAYS = 14;
const LONGEST = 200;

/**
 * The name of a company as it is kept: in one line, and without signs nobody sees. Undefined: it is empty or too long.
 * Two of those signs stay, because some languages need them inside a word. Those that turn the direction of a text go: they could make one name look like another.
 */
export function companyNameOf(typed: unknown): string | undefined {
  if (typeof typed !== 'string' || typed.length > 10 * LONGEST || /\p{Cs}/u.test(typed)) return undefined;
  const name = typed.normalize('NFC').replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, (sign) => (sign === '\u200c' || sign === '\u200d' ? sign : '')).trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(name) && [...name].length <= LONGEST ? name : undefined;
}

const fieldsOf = (value: unknown, ...wanted: string[]): Record<string, unknown> | undefined => (
  typeof value === 'object' && value !== null && Object.keys(value).sort().join() === wanted.sort().join() ? value as Record<string, unknown> : undefined);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 100;
const isSize = (value: unknown): value is CompanySize => companySizes.some((one) => one === value);

/** An answer to one of the questions. Whether the country and its time zone are there, the rules look at. */
export type SetUpSent = { name: string } | { country: string; zone?: string } | { size: CompanySize };
export function setUpSentOf(value: unknown): SetUpSent | undefined {
  const name = companyNameOf(fieldsOf(value, 'name')?.name);
  if (name !== undefined) return { name };
  const size = fieldsOf(value, 'size')?.size;
  if (isSize(size)) return { size };
  return countryOf(value);
}
function countryOf(value: unknown): { country: string; zone?: string } | undefined {
  const { country, zone } = fieldsOf(value, 'country') ?? fieldsOf(value, 'country', 'zone') ?? {};
  return isText(country) && (zone === undefined || isText(zone)) ? { country, ...(zone !== undefined && { zone }) } : undefined;
}

// ── The invitation ──

/** Where a person begins. The key stands behind "#" there, which a browser sends to nobody: so it is in no log. */
export const SET_UP_ADDRESS = '/set-up';
export const invitationLink = (app: string, key: string): string => `${new URL(SET_UP_ADDRESS, app).href}#${key}`;
const KEY = /^[\w-]{43}$/;
/** The key in what stands behind "#", or in a whole link. */
export const invitationKeyOf = (link: string): string | undefined => { const key = link.slice(link.indexOf('#') + 1).trim(); return KEY.test(key) ? key : undefined; };
/** POST: looks at an invitation. Whoever is signed in with its address takes it up. */
export const INVITATION_PATH = '/api/set-up/invitation';
export const invitationOf = (value: unknown): string | undefined => { const key = fieldsOf(value, 'invitation')?.invitation; return typeof key === 'string' && KEY.test(key) ? key : undefined; };

/**
 * `holds`: it is for this address, and whoever asks is not signed in with it. `yours`: they are, and can answer the questions. `used`: a company was made with it.
 * `none`: it is over, was taken back, or never was. `waits`: too many came from one place.
 */
export type InvitationAnswer = { state: 'holds'; address: string } | { state: 'yours' | 'used' | 'none' | 'away' } | { state: 'waits'; seconds: number };
export function isInvitationAnswer(value: unknown): value is InvitationAnswer {
  const all = value as { state?: unknown; address?: unknown; seconds?: unknown } | null | undefined;
  return ['yours', 'used', 'none', 'away'].includes(String(all?.state)) || (all?.state === 'holds' && typeof all.address === 'string') || (all?.state === 'waits' && typeof all.seconds === 'number');
}

/** Somebody asks for a code, and perhaps with an invitation. */
export function askedWithInvitationOf(value: unknown): { address: string; invitation: string } | undefined {
  const { address, invitation } = fieldsOf(value, 'address', 'invitation') ?? {};
  if (typeof address !== 'string' || address.length > 1000 || typeof invitation !== 'string' || !KEY.test(invitation)) return undefined;
  const plain = plainAddress(address);
  return isEmailAddress(plain) ? { address: plain, invitation } : undefined;
}

// ── Answering them ──

/** GET: the question that comes next. PUT: an answer, as `SetUpSent`. After the last one the company is made. */
export const SET_UP_PATH = '/api/set-up';
export interface SetUpAnswers { name?: string; country?: string; zone?: string; size?: string }
/** `made`: this answer made the company, and the page shows it. `nothing`: there is nothing to answer any more, and nothing was done. Another press was quicker, or the invitation is over. An answer that is not right is refused, and never comes back as one of these. */
export type SetUpAnswer = { state: 'question'; question: SetUpQuestion; answers: SetUpAnswers } | { state: 'made' | 'nothing' | 'away' | /** The records went away in the very moment of keeping it. */ 'unknown' };
export function isSetUpAnswer(value: unknown): value is SetUpAnswer {
  const all = value as { state?: unknown; question?: unknown; answers?: unknown } | null | undefined;
  return all?.state === 'made' || all?.state === 'unknown' || all?.state === 'nothing' || all?.state === 'away' || (all?.state === 'question' && setUpQuestions.some((one) => one === all.question) && typeof all.answers === 'object' && all.answers !== null);
}

/** GET: every country, with its name in the language of the app, and the forms one can choose. */
export const COUNTRIES_PATH = '/api/countries';
export interface Named { id: string; name: string }
export interface Country extends Named {
  /** Its name in its own language, for the search. */
  own: string;
  /** More than one: the person is asked which. None: nobody has said which one it has, and the person chooses from all. */
  zones: string[];
}
export type CountriesAnswer = { state: 'countries'; countries: Country[]; currencies: Named[]; /** Every time zone there is, by its key. */ zones: Record<string, string>; dates: string[]; numbers: string[] };
export const isCountriesAnswer = (value: unknown): value is CountriesAnswer => {
  const all = value as Partial<CountriesAnswer> | null | undefined;
  return all?.state === 'countries' && [all.countries, all.currencies, all.dates, all.numbers].every(Array.isArray) && typeof all.zones === 'object';
};

// ── The settings of a company ──

/** What can be changed. A step that adds a setting names it here: docs/reference/setting-up.md. */
export const companySettings = ['name', 'country', 'currency', 'dates', 'numbers', 'zone', 'size'] as const;
export type CompanySetting = (typeof companySettings)[number];
export type SettingsOfCompany = Record<CompanySetting, string>;
/** Where a person opens them. */
export const SETTINGS_ADDRESS = '/settings';
/** GET: all of them. PUT: one is changed. */
export const SETTINGS_PATH = '/api/company/settings';
/** PUT: the first person hands over to somebody else. */
export const FIRST_PERSON_PATH = '/api/company/first-person';

/** PUT: whoever is signed in says what they are called. */
export const YOUR_NAME_PATH = '/api/company/your-name';
export const yourNameOf = (value: unknown): string | undefined => companyNameOf(fieldsOf(value, 'name')?.name);

/** One setting and its new value. A country may come with its time zone. */
export type SettingSent = { setting: Exclude<CompanySetting, 'country'>; value: string; /** Another legal company has this name, and it is meant. */ sure?: true } | { setting: 'country'; value: string; zone?: string };
export function settingSentOf(sent: unknown): SettingSent | undefined {
  const meant = fieldsOf(sent, 'setting', 'value', 'sure');
  if (meant) { const name = meant.setting === 'name' && meant.sure === true ? companyNameOf(meant.value) : undefined; return name === undefined ? undefined : { setting: 'name', value: name, sure: true }; }
  const { setting, value, zone } = fieldsOf(sent, 'setting', 'value') ?? fieldsOf(sent, 'setting', 'value', 'zone') ?? {};
  if (setting === 'name') { const name = zone === undefined ? companyNameOf(value) : undefined; return name === undefined ? undefined : { setting, value: name }; }
  if (!isText(value)) return undefined;
  if (setting === 'country') { const is = countryOf({ country: value, ...(zone !== undefined && { zone }) }); return is && { setting, value, ...(is.zone !== undefined && { zone: is.zone }) }; }
  if (zone !== undefined) return undefined;
  const right = { currency: /^[A-Z]{3}$/.test(value), dates: isDayForm(value), numbers: isNumberForm(value), zone: true, size: isSize(value) };
  return typeof setting === 'string' && Object.hasOwn(right, setting) && right[setting as keyof typeof right] ? { setting: setting as keyof typeof right, value } : undefined;
}
export const firstPersonOf = (value: unknown): string | undefined => { const person = fieldsOf(value, 'person')?.person; return typeof person === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(person) ? person : undefined; };

/** `people`: everybody with an entry that holds, the first person among them. */
export type SettingsAnswer = { state: 'settings'; settings: SettingsOfCompany; people: LogPerson[]; first: string } | { state: 'away' };
export const isSettingsAnswer = (value: unknown): value is SettingsAnswer => {
  const all = value as Partial<Extract<SettingsAnswer, { state: 'settings' }>> | { state: 'away' } | null | undefined;
  return all?.state === 'away' || (all?.state === 'settings' && typeof all.settings === 'object' && Array.isArray(all.people) && typeof all.first === 'string');
};
/** What came of a change: it is done, or nothing was. `unknown`: no answer came from the records in the very moment of keeping it. */
export type ChangedAnswer = { state: 'changed' | 'not-done' | 'unknown' | 'away' } | SameName;
/** Another one is called so, and nobody has said that it is meant. Nothing was done. */
export interface SameName { state: 'same-name'; name: string; open: boolean }
export const isChangedAnswer = (value: unknown): value is ChangedAnswer => {
  const all = value as { state?: unknown; name?: unknown } | null | undefined;
  return ['changed', 'not-done', 'unknown', 'away'].includes(String(all?.state)) || (all?.state === 'same-name' && typeof all.name === 'string');
};

// ── What comes next ──

/** The list of a new company, in its order. How a step adds one, and says that it is done: docs/reference/setting-up.md. */
export const nextThings = ['your-name', 'places', 'teams', 'people', 'inviting'] as const;
export type NextThing = (typeof nextThings)[number];
/** GET: the list. PUT: one is put away, or brought back. */
export const NEXT_PATH = '/api/next';
export type NextAnswer = { state: 'next'; things: { thing: NextThing; gone?: 'done' | 'put-away' }[] } | { /** The list is for the first person, and whoever asks is somebody else. Home asks for everybody, so this is no fault. */ state: 'not-yours' } | { state: 'away' };
export const isNextAnswer = (value: unknown): value is NextAnswer => { const all = value as { state?: unknown; things?: unknown } | null | undefined; return all?.state === 'away' || all?.state === 'not-yours' || (all?.state === 'next' && Array.isArray(all.things)); };
export function nextSentOf(value: unknown): { thing: NextThing; away: boolean } | undefined {
  const { thing, away } = fieldsOf(value, 'thing', 'away') ?? {};
  const known = nextThings.find((one) => one === thing);
  return known && typeof away === 'boolean' ? { thing: known, away } : undefined;
}

// ── In the trial version ──

/** POST: makes an invitation. The real app has no such door. */
export const TRIAL_INVITATION_PATH = '/api/trial/invitation';
export const invitedAddressOf = (value: unknown): string | undefined => { const address = fieldsOf(value, 'address')?.address; const plain = typeof address === 'string' && address.length <= 1000 ? plainAddress(address) : ''; return isEmailAddress(plain) ? plain : undefined; };
export type InvitedAnswer = { state: 'invited' | 'away' };
export const isInvitedAnswer = (value: unknown): value is InvitedAnswer => ['invited', 'away'].includes(String((value as { state?: unknown } | null | undefined)?.state));
