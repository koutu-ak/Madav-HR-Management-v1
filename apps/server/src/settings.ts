import { appAddress } from '@madav-hr-management-v1/records';
import { isEmailAddress } from '@madav-hr-management-v1/shared';
import { readLockPeople, type LockPerson } from './lock.ts';
import { ways, type WayName } from './sending.ts';

export interface Settings {
  /** Where the records are, for the role the app asks with: DATABASE_URL. */
  databaseUrl: string;
  /** The same records, for the role that owns the tables and changes their shape: SHAPE_DATABASE_URL. Not there: this app changes nothing. */
  shapeUrl?: string;
  /** The password of the app's role: APP_PASSWORD. With it the app makes that role itself, and DATABASE_URL is worked out from SHAPE_DATABASE_URL. */
  appPassword?: string;
  /** On which address of this computer the app answers: HOST. */
  host: string;
  /** On which port: PORT. */
  port: number;
  /** The folder with the built page: PAGE_FOLDER. */
  pageFolder: string;
  /** The page for us is handed out: WATCH_PAGE. Not there: it is not. */
  watchPage?: true;
  /** The page with the log of a company is handed out: LOG_PAGE. Not there: it is not. */
  logPage?: true;
  /** How emails are sent: EMAIL_WAY. Not there: none is, and they wait on the list. */
  emailWay?: WayName;
  /** To which address of ours an alarm goes: ALARM_EMAIL. Not there: to none. */
  alarmEmail?: string;
  /** This is the trial version: TRIAL. Not there: it is the real app. */
  trial?: {
    /** Who may open it: TRIAL_PEOPLE. An empty list: nobody. */
    people: LockPerson[];
  };
  /** So many doors of the hosting service stand before the app, each of which writes down whom it has seen: FRONT_DOORS. Not there: none, and whoever asks is taken by the address they come from. */
  frontDoors?: number;
  /** The commit this app was built from: COMMIT, or RENDER_GIT_COMMIT, which Render sets by itself. */
  commit?: string;
}

/** Whether an app that listens on this address is reached from this very computer alone. */
export const isThisComputer = (host: string): boolean => /^(localhost|127(\.\d{1,3}){3}|::1)$/.test(host);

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
  const isAddress = (v: string) => /^postgres(ql)?:\/\/./.test(v) && URL.canParse(v);
  // With a password for the app's role, its address is the owner's with that role. Both at once would be two answers to one question.
  const password = from.APP_PASSWORD?.trim();
  if (password) {
    read('APP_PASSWORD', (v) => /^[!-~]{20,}$/.test(v), 'at least 20 plain signs without a space');
    if (from.DATABASE_URL?.trim()) wrong.push('The settings DATABASE_URL and APP_PASSWORD are both there. With APP_PASSWORD the app works its own address out from SHAPE_DATABASE_URL. Take one of them out.');
    const owner = read('SHAPE_DATABASE_URL', isAddress, 'the address of the records for the role that owns the tables. With APP_PASSWORD it has to be there, and begins with postgres://');
    if (isAddress(owner)) from = { ...from, DATABASE_URL: appAddress(owner, password) };
  }
  const settings: Settings = {
    databaseUrl: password && !from.DATABASE_URL ? '' : read('DATABASE_URL', isAddress, 'the address of the records, and begins with postgres://'),
    host: read('HOST', () => true, 'the address the app answers on, such as 127.0.0.1 or 0.0.0.0'),
    port: Number(read('PORT', (v) => /^\d{1,5}$/.test(v) && Number(v) <= 65535, 'a number up to 65535')),
    pageFolder: read('PAGE_FOLDER', () => true, 'the folder with the built page'),
  };
  if (password) settings.appPassword = password;
  // It may be missing: then the app has no right to change the shape, and says so when a change has not run. It never takes the other address for it.
  if (from.SHAPE_DATABASE_URL?.trim()) settings.shapeUrl = read('SHAPE_DATABASE_URL', isAddress, 'the address of the records for the role that changes their shape, and begins with postgres://');
  // These may be missing too. Anything but "on" and "off" is a mistake, and never means "on".
  const isOn = (name: string): boolean => {
    const value = from[name]?.trim() ?? '';
    if (value && !['on', 'off'].includes(value)) wrong.push(`The setting ${name} is not right. It is "on" or "off". Missing, it is off.`);
    return value === 'on';
  };
  if (isOn('WATCH_PAGE')) settings.watchPage = true;
  if (isOn('LOG_PAGE')) settings.logPage = true;
  // One that is not known stops the start. It never means another way.
  const way = from.EMAIL_WAY?.trim();
  if (way) {
    if (Object.hasOwn(ways, way)) settings.emailWay = way as WayName;
    else wrong.push(`The setting EMAIL_WAY is not right. It is one of: ${Object.keys(ways).join(', ')}. Missing, no email is sent.`);
  }
  if (from.ALARM_EMAIL?.trim()) settings.alarmEmail = read('ALARM_EMAIL', isEmailAddress, 'the address an alarm goes to, such as alarms@example.com');
  const people = readLockPeople(from.TRIAL_PEOPLE ?? '');
  if (!people) wrong.push('The setting TRIAL_PEOPLE is not right. It is "name: password" for each person, with a comma between two people. A password has at least 12 signs and no comma. No name is there twice.');
  if (isOn('TRIAL')) {
    settings.trial = { people: people ?? [] };
    settings.watchPage = settings.logPage = true;
    // Nobody in the trial version is real, so no email of it ever leaves the app. The server refuses to start there with any other way.
    settings.emailWay ??= 'trial';
    settings.alarmEmail ??= 'alarms@example.com';
    if (!settings.shapeUrl) wrong.push('The setting SHAPE_DATABASE_URL is missing. The trial version needs it, to put the made-up companies in and to move the day.');
  } else if (from.TRIAL_PEOPLE?.trim()) {
    // Somebody took the one setting out and left the other: the door would stand open, and nobody would know it.
    wrong.push('The setting TRIAL_PEOPLE is there, and TRIAL is not "on". The names and passwords are for the trial version alone. Set TRIAL to "on", or take TRIAL_PEOPLE out.');
  }
  if (from.FRONT_DOORS?.trim()) settings.frontDoors = Number(read('FRONT_DOORS', (v) => /^[0-5]$/.test(v), 'how many doors of the hosting service stand before the app, from 0 to 5'));
  const commit = (from.COMMIT ?? from.RENDER_GIT_COMMIT)?.trim();
  if (commit && /^[0-9a-f]{7,64}$/.test(commit)) settings.commit = commit;
  if (wrong.length) throw new Error([...new Set(wrong)].join('\n'));
  return settings;
}
