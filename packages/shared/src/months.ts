import { language, wording } from './wording.ts';

/** "6 months", "1 year", "2 years". */
export const monthsInWords = (months: number): string => {
  const count = (number: number) => number.toLocaleString(language.code);
  return months % 12 ? wording.log.months(count(months)) : wording.log.years(count(months / 12), months === 12);
};
