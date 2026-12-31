// The words of the app in each language it speaks. A language is added as a file beside words/en.ts, and one line in `languages`.
import { en } from './words/en.ts';

/** What every language has to say. A word that is missing in one is found by `npm run types`. */
export type Wording = typeof en;

export interface Language {
  /** Which way it is written. The whole screen follows. */
  direction: 'ltr' | 'rtl';
  words: Wording;
}

export const languages = {
  en: { direction: 'ltr', words: en },
} satisfies Record<string, Language>;

/** The language the app speaks. The one place that chooses it. */
export const language: { code: keyof typeof languages } & Language = { code: 'en', ...languages.en };

/** Every word a person reads in the app comes from here. */
export const wording: Wording = language.words;
