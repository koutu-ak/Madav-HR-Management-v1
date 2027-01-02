// The form of a note about a fault. How a step reports one: docs/reference/faults.md.
import { wording } from './wording.ts';

// What may stand in a note is the short list here: number, kind, place, count, and the first and the last time. A text never does:
// what a program or PostgreSQL says about a fault can carry a value that somebody typed.

/** Each kind of fault, and which part of the app it speaks of. One that is not here cannot be written down. */
export const faultKinds = {
  /** A screen broke while it was drawn. */
  'screen-broken': 'screens',
  /** Something in the page broke beside the drawing, such as a press that did not do its work. */
  'page-broken': 'screens',
  /** The page asked the server, and nobody answered. */
  'server-away': 'screens',
  /** The page got an answer it does not know. */
  'answer-strange': 'screens',
  /** The server's own program broke. */
  'program-broken': 'rules',
  /** It broke where nothing held it. The app ends itself, and is started anew. */
  'program-ended': 'rules',
  'records-away': 'records',
  /** A connection was lost while nobody asked. */
  'connection-lost': 'records',
  /** The records took too long, or others were using what was asked for. */
  'records-busy': 'records',
  /** The records have no room, for what is written or for one more connection. */
  'records-full': 'records',
  /** A value did not fit: too long, or not a day or a number. */
  'value-refused': 'records',
  /** A rule of the records was broken, such as one of a kind. */
  'rule-refused': 'records',
  /** The records did not understand, or are of another shape. */
  'question-refused': 'records',
  /** A change to the shape of the records did not run, and is not tried again. */
  'change-refused': 'records',
  /** An email did not go out. It is tried again. */
  'sending-failed': 'rules',
  /** It was tried for a day. */
  'email-given-up': 'rules',
  /** It may have gone out or not, and a second one would be worse than none. */
  'email-in-doubt': 'rules',
} as const satisfies Record<string, FaultArea>;

export type FaultArea = 'screens' | 'rules' | 'records';
export type FaultKind = keyof typeof faultKinds;

export interface FaultNote {
  number: string;
  kind: FaultKind;
  /** A place the app itself has: a screen, a door of the server, a part of it. Never an address as somebody typed it. */
  place: string;
  count: number;
  first: Date;
  last: Date;
}

/**
 * The short number of a fault: six digits, worked out from its kind and place alone.
 * So the page and the server give the same one without asking each other, also while the records are away.
 * Very rarely two faults share a number. Their kind and place still tell them apart.
 */
export function faultNumber(kind: FaultKind, place: string): string {
  // FNV-1a, a public method that spreads short texts evenly.
  let hash = 0x811c9dc5;
  for (const sign of `${kind} ${place}`) hash = Math.imul(hash ^ (sign.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  return String(100_000 + (hash % 900_000));
}

/** The parts of the server that are a place of their own. Every door of it is one too, by its pattern, such as "/api/people/:id". */
export const serverPlaces = ['records', 'shape', 'server', 'log', 'emails', 'sign-in', 'elsewhere'] as const;

/** Where the server puts the number of a fault, beside whatever it answers. */
export const FAULT_HEADER = 'fault-number';
export const isFaultNumber = (value: unknown): value is string => typeof value === 'string' && /^\d{6}$/.test(value);

// ── What the page tells the server ──

/** Where the page sends its faults. Anybody can reach this door, so what comes is taken only when all of it is known. */
export const FAULTS_PATH = '/api/faults';

export interface ToldFault { kind: FaultKind; place: string; count: number }

/** The most the page sends at once, and the highest count it may name. */
export const TOLD = { faults: 10, count: 100 } as const;

/** The places of the menu, the page for us, the log, the page for trial emails, signing in, setting up a company, its settings, and "app". A new place of the menu is one of them by itself. */
const isScreen = (screen: string) => ['watch', 'log', 'trial-emails', 'sign-in', 'set-up', 'settings', 'parts'].includes(screen) || Object.hasOwn(wording.places, screen);

/** The place of a fault in the page: the screen it happened on, or "app" for what stands around the screens. */
export const screenPlace = (screen: string): string => `screen ${isScreen(screen) ? screen : 'app'}`;

const isScreenPlace = (place: unknown): place is string => typeof place === 'string' && place.startsWith('screen ') && screenPlace(place.slice(7)) === place;

/** Has these fields and no other. */
const hasOnly = (value: unknown, fields: string[]): value is Record<string, unknown> => typeof value === 'object' && value !== null
  && Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));

/** What the page told, or undefined where anything in it is not known. */
export function readToldFaults(value: unknown): ToldFault[] | undefined {
  if (!hasOnly(value, ['faults']) || !Array.isArray(value.faults) || !value.faults.length || value.faults.length > TOLD.faults) return undefined;
  const known = value.faults.every((one: unknown) => hasOnly(one, ['kind', 'place', 'count'])
    && isFaultKind(one.kind) && faultKinds[one.kind] === 'screens' && isScreenPlace(one.place)
    && Number.isInteger(one.count) && Number(one.count) >= 1 && Number(one.count) <= TOLD.count);
  return known ? value.faults as ToldFault[] : undefined;
}

export const isFaultKind = (value: unknown): value is FaultKind => typeof value === 'string' && Object.hasOwn(faultKinds, value);

// ── Alarms: the few serious things ──

export const alarmKinds = ['app-down', 'backup-failed', 'information-at-risk'] as const;
export type AlarmKind = (typeof alarmKinds)[number];
export const isAlarmKind = (value: unknown): value is AlarmKind => alarmKinds.some((kind) => kind === value);

// ── The page for us ──

/** Where the page for us gets what it shows. The server has this door only while the setting for it is on. */
export const WATCH_PATH = '/api/watch';

/** `faults`: something went wrong there a short while ago. `away`: it cannot be reached now.
 * `unknown`: the notes cannot be read, so nobody can say that it is well. */
export type PartState = 'well' | 'faults' | 'away' | 'unknown';

/** A note as it travels: its times are texts. */
export type ListedFault = Omit<FaultNote, 'first' | 'last'> & { first: string; last: string };

export interface WatchAnswer {
  parts: Record<FaultArea, PartState>;
  alarms: { kind: AlarmKind; place: string; since: string }[];
  /** The newest first. */
  faults: ListedFault[];
  /** False while the records cannot be read: then only what the server holds itself is there. */
  whole: boolean;
  /** In the trial version alone: how many doors of the hosting service the setting names, and through how many the last questions came. No address is among it. */
  doors?: FrontDoors;
}
export interface FrontDoors { set: number; /** The most usual first. */ seen: { doors: number; questions: number }[] }

export function isWatchAnswer(value: unknown): value is WatchAnswer {
  const all = value as Partial<WatchAnswer> | null | undefined;
  return typeof all?.parts === 'object' && all.parts !== null && Array.isArray(all.alarms) && Array.isArray(all.faults) && typeof all.whole === 'boolean';
}

// ── For machines ──

/** Says that the app runs. */
export const HEALTH_PATH = '/api/health';
/** Says whether the records are reached. */
export const HEALTH_RECORDS_PATH = '/api/health/records';
export type HealthAnswer = { state: 'well' | 'away' };
