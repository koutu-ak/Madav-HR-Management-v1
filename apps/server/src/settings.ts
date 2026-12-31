export interface Settings {
  /** Where the records are: DATABASE_URL. */
  databaseUrl: string;
  /** On which address of this computer the app answers: HOST. */
  host: string;
  /** On which port: PORT. */
  port: number;
  /** The folder with the built page: PAGE_FOLDER. */
  pageFolder: string;
  /** The page for us is handed out: WATCH_PAGE. Not there: it is not. */
  watchPage?: true;
}

/** Reads the settings. What is missing or wrong is named, all of it at once, and nothing is filled in. */
export function readSettings(from: Record<string, string | undefined>): Settings {
  const wrong: string[] = [];
  const read = (name: string, right: (value: string) => boolean, form: string): string => {
    const value = from[name]?.trim() ?? '';
    // The value itself is never shown: an address of records holds a password.
    if (!value) wrong.push(`The setting ${name} is missing. It is ${form}.`);
    else if (!right(value)) wrong.push(`The setting ${name} is not right. It is ${form}.`);
    return value;
  };
  const settings: Settings = {
    databaseUrl: read('DATABASE_URL', (v) => /^postgres(ql)?:\/\/./.test(v) && URL.canParse(v), 'the address of the records, and begins with postgres://'),
    host: read('HOST', () => true, 'the address the app answers on, such as 127.0.0.1 or 0.0.0.0'),
    port: Number(read('PORT', (v) => /^\d{1,5}$/.test(v) && Number(v) <= 65535, 'a number up to 65535')),
    pageFolder: read('PAGE_FOLDER', () => true, 'the folder with the built page'),
  };
  // The one setting that may be missing. Anything but "on" and "off" is a mistake, and never means "on".
  const watch = from.WATCH_PAGE?.trim() ?? '';
  if (watch && !['on', 'off'].includes(watch)) wrong.push('The setting WATCH_PAGE is not right. It is "on" or "off". Missing, it is off.');
  if (wrong.length) throw new Error(wrong.join('\n'));
  return watch === 'on' ? { ...settings, watchPage: true } : settings;
}
