// The countries, and what is usual in each: its currency, its time zones, and how a day and a number are written there. No country is named here, and no rule of one.
// Names, time zones and forms come from Node.js itself, which brings Unicode's data along. Which currency a country has stands in the package cldr-core, from Unicode too,
// under the free Unicode licence, version 3: node_modules/cldr-core/LICENSE. A newer version of either brings what has changed.
import { createRequire } from 'node:module';
import type { CountriesAnswer, Country } from '@madav-hr-management-v1/shared';

const load = createRequire(import.meta.url);
type Used = Record<string, { _from?: string; _to?: string; _tender?: string }>;
const used = (load('cldr-core/supplemental/currencyData.json') as { supplemental: { currencyData: { region: Record<string, Used[]> } } }).supplemental.currencyData.region;
/** Every country and territory, and no group of them. */
const places = (load('cldr-core/supplemental/territoryInfo.json') as { supplemental: { territoryInfo: Record<string, unknown> } }).supplemental.territoryInfo;

/** What is usual in a country. */
export interface UsualThere { currency: string; dates: string; numbers: string; /** More than one: somebody has to choose. None: nobody has said which one it has. */ zones: string[] }

const isZone = (zone: string): boolean => { try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true; } catch { return false; } };
/** The currency of today. Where there are several, the first one is the usual one. */
const currencyOf = (country: string): string | undefined => (used[country] ?? []).flatMap((one) => Object.entries(one)).find(([, { _to, _tender }]) => _to === undefined && _tender !== 'false')?.[0];
/** The language most people read there, with its country. What is written in it shows what is usual. */
const localeOf = (country: string): Intl.Locale => new Intl.Locale(`und-${country}`).maximize().minimize();
const INVISIBLE = /[\u200e\u200f\u061c]/g;

function datesOf(locale: Intl.Locale): string {
  const parts = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', calendar: 'gregory', numberingSystem: 'latn', timeZone: 'UTC' }).formatToParts(new Date(0));
  const is: Record<string, string> = { day: 'dd', month: 'MM', year: 'yyyy' };
  const whole = parts.map(({ type, value }) => is[type] ?? value).join('').replace(INVISIBLE, '');
  // What some languages write behind it, such as a word for "year", is no part of the day.
  return whole.replace(/^[^dMy]+|[^dMy]+$/g, '');
}
const numbersOf = (locale: Intl.Locale): string => new Intl.NumberFormat(locale, { numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' } as Intl.NumberFormatOptions).format(1234567.89).replace(INVISIBLE, '').replace(/\u202f/g, '\u00a0');
function zonesOf(country: string): string[] {
  const locale = new Intl.Locale(`und-${country}`) as Intl.Locale & { getTimeZones?(): string[] | undefined; timeZones?: string[] };
  return [...new Set(locale.getTimeZones?.() ?? locale.timeZones ?? [])].filter(isZone);
}

const known = new Map<string, UsualThere>();
for (const country of Object.keys(places)) {
  const currency = currencyOf(country);
  // A code that was given up is written as the one that took its place.
  if (currency === undefined || !/^[A-Z]{2}$/.test(country) || new Intl.Locale(`und-${country}`).region !== country) continue;
  const locale = localeOf(country);
  known.set(country, { currency, dates: datesOf(locale), numbers: numbersOf(locale), zones: zonesOf(country) });
}
const everyZone = [...new Set([...Intl.supportedValuesOf('timeZone'), ...[...known.values()].flatMap(({ zones }) => zones)])].sort();
const formsIn = (which: 'dates' | 'numbers') => { const all = [...known.values()].map((one) => one[which]); return [...new Set(all)].sort((a, b) => all.filter((one) => one === b).length - all.filter((one) => one === a).length); };
const dates = formsIn('dates');
const numbers = formsIn('numbers');

/** Undefined: there is no such country. */
export const usualIn = (country: string): UsualThere | undefined => known.get(country);
export const isKnownForm = (which: 'dates' | 'numbers', form: string): boolean => (which === 'dates' ? dates : numbers).includes(form);
export const isKnownZone = (zone: string): boolean => everyZone.includes(zone);
const currencies = new Set([...known.values()].map(({ currency }) => currency));
export const isKnownCurrency = (currency: string): boolean => currencies.has(currency);

/** Everything that follows from a country. Undefined: there is no such country, or it has not one time zone, and none of its own was chosen. */
export function followsFrom(country: string, zone?: string): { country: string; currency: string; dates: string; numbers: string; zone: string } | undefined {
  const there = usualIn(country);
  if (!there) return undefined;
  const { zones, ...rest } = there;
  const own = zone ?? (zones.length === 1 ? zones[0] : undefined);
  return own !== undefined && (zones.length ? zones.includes(own) : isKnownZone(own)) ? { country, ...rest, zone: own } : undefined;
}

const made = new Map<string, CountriesAnswer>();
/** All countries with their names in this language, and the forms one can choose: those that are usual somewhere, the most usual first. */
export function answerCountries(language: string): CountriesAnswer {
  const kept = made.get(language);
  if (kept) return kept;
  const names = new Intl.DisplayNames(language, { type: 'region', fallback: 'code' });
  const moneys = new Intl.DisplayNames(language, { type: 'currency', fallback: 'code' });
  const ownName = (country: string) => new Intl.DisplayNames(localeOf(country), { type: 'region', fallback: 'code' }).of(country) ?? country;
  const inOrder = new Intl.Collator(language);
  const byName = (a: { name: string }, b: { name: string }) => inOrder.compare(a.name, b.name);
  const place = (zone: string) => (zone.split('/').slice(1).join(', ') || zone).replaceAll('_', ' ');
  const clock = (zone: string) => new Intl.DateTimeFormat(language, { timeZone: zone, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find(({ type }) => type === 'timeZoneName')?.value;
  const answer: CountriesAnswer = {
    state: 'countries',
    countries: [...known].map(([id, { zones }]): Country => ({ id, name: names.of(id) ?? id, own: ownName(id), zones })).sort(byName),
    currencies: [...currencies].map((id) => ({ id, name: moneys.of(id) ?? id })).sort(byName),
    zones: Object.fromEntries(everyZone.map((zone) => [zone, `${place(zone)} (${clock(zone) ?? zone})`])),
    dates, numbers,
  };
  made.set(language, answer);
  return answer;
}
