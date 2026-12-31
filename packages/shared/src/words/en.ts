// English. A word that needs a name or a number in its middle is a function, because each language puts it elsewhere.
import type { AlarmKind, FaultArea, FaultKind, PartState, serverPlaces } from '../faults.ts';

export const en = {
  appName: 'Madav HR',
  /** The name of the browser's tab, for every page but Home. */
  tab: (page: string) => `${page} · Madav HR`,
  loading: 'One moment, please.',
  away: {
    title: 'We cannot reach your information.',
    line: 'The page tries again by itself. You do not need to do anything.',
  },
  broken: {
    title: 'Something went wrong.',
    line: 'This page could not be shown. Try again, or choose another place in the menu.',
    again: 'Try again',
  },
  /** What stands beside everything that went wrong: its number, and what to do with it. */
  fault: {
    number: (number: string) => `If it goes on, tell us this number: ${number}.`,
    page: 'Something on this page did not work. Load the page again, and look whether your last step is there.',
    again: 'Load the page again',
    close: 'Close',
  },
  notThere: {
    name: 'Page not found',
    /** The same for what is not there and for what belongs to another company. */
    title: 'This page does not exist.',
    line: 'The address may have a typing mistake, or the page has moved.',
    back: 'Back to Home',
  },
  company: {
    line: 'You see what belongs to this company, and nothing of any other.',
  },
  builtLater: {
    title: (place: string) => `${place}.`,
    name: 'Nothing to see here yet.',
    line: 'This place is built later.',
  },
  menu: {
    menu: 'Menu',
    open: 'Open the menu',
    close: 'Close the menu',
    madav: 'Madav',
  },
  places: {
    home: 'Home',
    hiring: 'Hiring',
    joining: 'Joining',
    people: 'People',
    figures: 'Figures',
    bringInStaff: 'Bring in staff',
    fields: 'Fields',
  },
  /** The page for us. */
  watch: {
    name: 'How the app is',
    title: 'How the app is.',
    line: 'For us alone. It looks again by itself every few seconds.',
    parts: 'The parts',
    part: { screens: 'Screens', rules: 'Rules', records: 'Records' } satisfies Record<FaultArea, string>,
    state: {
      well: 'Well.',
      faults: 'It works, and something went wrong there in the last hour.',
      away: 'It cannot be reached now.',
      unknown: 'Not known while the records are away.',
    } satisfies Record<PartState, string>,
    alarm: {
      'app-down': 'The app is down. Nobody can work.',
      'backup-failed': 'A backup failed.',
      'information-at-risk': 'Information is at risk.',
    } satisfies Record<AlarmKind, string>,
    since: (when: string, place: string) => `Since ${when}, at ${place}.`,
    faults: 'Faults',
    faultsLine: 'Each one once, the newest first. The number is the one a person sees.',
    none: 'No faults.',
    noneLine: 'Nothing went wrong since these notes began.',
    notWhole: 'The older notes stand in the records, which cannot be read now. Here are the newest alone.',
    fault: (number: string, kind: string) => `${number}. ${kind}`,
    at: (place: string) => `At ${place}.`,
    once: (when: string) => `Once, on ${when}.`,
    often: (count: string, first: string, last: string) => `${count} times, the first on ${first}, the last on ${last}.`,
    kind: {
      'screen-broken': 'A screen could not be shown',
      'page-broken': 'Something in the page did not work',
      'server-away': 'The page got no answer from the server',
      'answer-strange': 'The page got an answer it does not know',
      'program-broken': 'The server’s program broke, and went on',
      'program-ended': 'The server’s program broke, and ended',
      'records-away': 'The records could not be reached',
      'connection-lost': 'A connection to the records was lost',
      'records-busy': 'The records took too long',
      'records-full': 'The records have no room',
      'value-refused': 'The records refused a value that does not fit',
      'rule-refused': 'The records refused what breaks a rule of theirs',
      'question-refused': 'The records did not understand a question',
      'change-refused': 'A change to the shape of the records did not run',
    } satisfies Record<FaultKind, string>,
    place: {
      records: 'the records',
      shape: 'the shape of the records',
      server: 'the server',
      elsewhere: 'a place that has no name',
      app: 'the frame around the pages',
      watch: 'this page',
    } satisfies Record<(typeof serverPlaces)[number] | 'app' | 'watch', string>,
  },
  face: {
    toLight: 'Change to light mode',
    toDark: 'Change to dark mode',
  },
};
