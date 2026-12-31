// English. A word that needs a name or a number in its middle is a function, because each language puts it elsewhere.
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
  notThere: {
    name: 'Page not found',
    title: 'This page is not here.',
    line: 'The address may have a typing mistake, or the page has moved.',
    back: 'Back to Home',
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
  face: {
    toLight: 'Change to light mode',
    toDark: 'Change to dark mode',
  },
};
