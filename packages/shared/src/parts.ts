// Places, teams and legal companies, and to which of them each person belongs: what the page and the server send each other. How it holds: docs/reference/places-and-teams.md.
import { companyNameOf } from './set-up.ts';

/** What a company is made of. The log names them by these words, so they stay. */
export const companyParts = ['place', 'team', 'legal-company'] as const;
export type CompanyPart = (typeof companyParts)[number];
/** The deepest a team can stand. PostgreSQL holds the same. */
export const TEAM_LEVELS = 20;

// ── Names ──

/** What a name is compared by: whatever its capitals, blanks and accents. The marks that make another letter of it in some writings stay. */
export const plainName = (name: string): string => name.normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff]/g, '').toUpperCase().toLowerCase().replace(/[\s\u200c\u200d]/gu, '').normalize('NFC');

// ── What is there ──

interface Listed { id: string; name: string; open: boolean; /** So many belong to it now. Whoever has left is not counted. */ people: number }
export interface ListedPlace extends Listed { country: string; zone: string }
export interface ListedTeam extends Listed { above?: string }
export interface ListedLegalCompany extends Listed { country: string; zone: string; /** The one the whole company is named after. There is always exactly one, and it is open. */ main: boolean }
export interface PartsOfCompany { places: ListedPlace[]; teams: ListedTeam[]; legalCompanies: ListedLegalCompany[] }

/** GET: all of them, in the order of their names. */
export const PARTS_PATH = '/api/company/parts';
export type PartsAnswer = ({ state: 'parts' } & PartsOfCompany) | { state: 'away' };
export const isPartsAnswer = (value: unknown): value is PartsAnswer => {
  const all = value as Partial<Extract<PartsAnswer, { state: 'parts' }>> | { state: 'away' } | null | undefined;
  return all?.state === 'away' || (all?.state === 'parts' && [all.places, all.teams, all.legalCompanies].every(Array.isArray));
};

/** Somebody, and where they belong. There is always a legal company. */
export interface BelongingPerson { id: string; name: string; legalCompany: string; place?: string; team?: string }
/** GET: everybody with an entry that holds. PUT, with their key behind it: where one of them belongs. */
export const BELONGING_PATH = '/api/company/belonging';
export type BelongingAnswer = { state: 'belonging'; people: BelongingPerson[] } | { state: 'away' };
export const isBelongingAnswer = (value: unknown): value is BelongingAnswer => {
  const all = value as Partial<Extract<BelongingAnswer, { state: 'belonging' }>> | { state: 'away' } | null | undefined;
  return all?.state === 'away' || (all?.state === 'belonging' && Array.isArray(all.people));
};

// ── What is done ──

/** POST: one is added. PUT, with its key behind it: it is changed. */
export const PART_PATHS = { place: '/api/company/places', team: '/api/company/teams', 'legal-company': '/api/company/legal-companies' } as const satisfies Record<CompanyPart, string>;
/** Where a person opens them. Behind it stands the key of one. */
export const PART_ADDRESSES = { place: '/places', team: '/teams', 'legal-company': '/legal-companies' } as const satisfies Record<CompanyPart, string>;
export const BELONGING_ADDRESS = '/who-is-where';

const KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isPartKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value);

/** Everything in it is known and in its form, and what has to be there is there. Otherwise undefined. */
function formed<T extends object>(value: unknown, wanted: { [K in keyof Required<T>]: (one: unknown) => unknown }, needed: (keyof T)[]): T | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const sent = value as Record<string, unknown>;
  if (Object.keys(sent).some((name) => !Object.hasOwn(wanted, name)) || needed.some((name) => !Object.hasOwn(sent, name))) return undefined;
  const all = Object.entries(sent).map(([name, one]) => [name, wanted[name as keyof T](one)] as const);
  return all.some(([, one]) => one === undefined) ? undefined : Object.fromEntries(all) as T;
}
const key = (value: unknown) => (isPartKey(value) ? value : undefined);
/** A key, or null for none. */
const keyOrNone = (value: unknown) => (value === null ? null : key(value));
const flag = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
const country = (value: unknown) => (typeof value === 'string' && /^[A-Z]{2}$/.test(value) ? value : undefined);
const zone = (value: unknown) => (typeof value === 'string' && value.length <= 100 ? value : undefined);

/**
 * A new one. The page makes its key, so that the same press sent twice makes one, and the page finds it again when an answer was lost.
 * `sure`: another one of that name is there, and this is meant.
 */
export interface NewPart { id: string; name: string; country?: string; zone?: string; above?: string | null; sure?: boolean }
export const newPartOf = (part: CompanyPart, value: unknown): NewPart | undefined => {
  const found = formed<NewPart>(value, { id: key, name: companyNameOf, country, zone, above: keyOrNone, sure: flag }, ['id', 'name']);
  const right = part === 'team' ? found?.country === undefined && found?.zone === undefined : found?.country !== undefined && found.above === undefined;
  return right ? found : undefined;
};

/**
 * One change: another name, another team above it, closed, or opened again.
 * When it closes, `people` is where its people go, and `teams` where the teams under it go. null: nowhere. Left out: nobody was asked yet.
 */
export type PartChange = { name: string; sure?: boolean } | { above: string | null } | { open: false; people?: string | null; teams?: string | null } | { open: true; sure?: boolean };
export function partChangeOf(part: CompanyPart, value: unknown): PartChange | undefined {
  const closes = (one: unknown) => (one === false ? one : undefined);
  const opens = (one: unknown) => (one === true ? one : undefined);
  return formed<{ name: string; sure?: boolean }>(value, { name: companyNameOf, sure: flag }, ['name'])
    ?? formed<{ open: true; sure?: boolean }>(value, { open: opens, sure: flag }, ['open'])
    ?? (part === 'team' ? formed<{ above: string | null }>(value, { above: keyOrNone }, ['above']) : undefined)
    ?? formed<{ open: false; people?: string | null; teams?: string | null }>(value, { open: closes, people: part === 'legal-company' ? key : keyOrNone, ...(part === 'team' ? { teams: keyOrNone } : { teams: () => undefined }) }, ['open']);
}

/** Where somebody belongs from now on. What is left out stays. null: nowhere. */
export interface BelongingSent { legalCompany?: string; place?: string | null; team?: string | null }
export const belongingSentOf = (value: unknown): BelongingSent | undefined => {
  const found = formed<BelongingSent>(value, { legalCompany: key, place: keyOrNone, team: keyOrNone }, []);
  return found && Object.keys(found).length ? found : undefined;
};

/**
 * What came of it. Only with `changed` something was done.
 * `same-name`: another one is called so, and nobody has said that it is meant. `circle`: a team would stand under itself. `too-deep`: it would stand lower than TEAM_LEVELS.
 * `closed`: what was chosen is closed, or the team above it is. `asks`: so many people, or teams under it, have to go somewhere first, or the whole company needs another main one. `last`: there is no other legal company.
 */
export type PartDone = { state: 'changed' | 'circle' | 'too-deep' | 'closed' | 'last' } | { state: 'same-name'; name: string; open: boolean } | { state: 'asks'; people: number; teams: number };
/** `not-done`: it failed, and nothing was done. `unknown`: the records went away in the very moment of keeping it. */
export type PartAnswer = PartDone | { state: 'not-done' | 'unknown' | 'away' };
const STATES = ['changed', 'circle', 'too-deep', 'closed', 'last', 'not-done', 'unknown', 'away'];
export const isPartAnswer = (value: unknown): value is PartAnswer => {
  const all = value as { state?: unknown; name?: unknown; people?: unknown; teams?: unknown } | null | undefined;
  return STATES.includes(String(all?.state)) || (all?.state === 'same-name' && typeof all.name === 'string') || (all?.state === 'asks' && typeof all.people === 'number' && typeof all.teams === 'number');
};
