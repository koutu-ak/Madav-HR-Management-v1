// The forms of a company: how a day and a number are written there, and what time it is. Which ones a country has comes from packages/rules.

/** A form for days is a pattern, such as "dd.MM.yyyy". One for numbers is the same number each time, written that way: "1.234.567,89". */
const SAMPLE = '123456789';
export const isDayForm = (form: string): boolean => /^\P{L}*(dd|MM|yyyy)\P{L}+(dd|MM|yyyy)\P{L}+(dd|MM|yyyy)\P{L}*$/u.test(form) && ['dd', 'MM', 'yyyy'].every((part) => form.includes(part));
export const isNumberForm = (form: string): boolean => /^\d+(\D\d+)*\D\d\d$/u.test(form) && form.replace(/\D/g, '') === SAMPLE;

/** The day it is at this moment in a time zone, as the company writes it. */
export function dayIn(form: string, zone: string, when: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(when);
  const of = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return form.replace('dd', of('day')).replace('MM', of('month')).replace('yyyy', of('year'));
}
/** The clock there, from 00:00 to 23:59. */
export const clockIn = (zone: string, when: Date): string => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(when);

/** A number as the company writes it, with so many digits behind the sign. */
export function numberIn(form: string, number: number, digits = 2): string {
  const [whole = '', rest = ''] = Math.abs(number).toFixed(digits).split('.');
  const [, last = '', sign = ''] = /(\d+)(\D)\d\d$/u.exec(form) ?? [];
  const groups = form.slice(0, -3 - last.length).split(/\D/u).filter(Boolean);
  // The form shows the first groups from the end, and the one farther in front says how large all others are.
  const between = /\d(\D)\d/u.exec(form)?.[1] ?? '';
  const sizes = groups.length ? [last.length, ...groups.slice(1).reverse().map(({ length }) => length)] : [Infinity];
  const parts: string[] = [];
  for (let left = whole, i = 0; left; i += 1) {
    const size = sizes[Math.min(i, sizes.length - 1)] ?? Infinity;
    parts.unshift(left.slice(-size));
    left = left.slice(0, -size);
  }
  return `${number < 0 && Number(whole + rest) ? '-' : ''}${parts.join(between)}${digits ? sign + rest : ''}`;
}
