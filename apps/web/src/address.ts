import type { MouseEvent } from 'react';
import { useSyncExternalStore } from 'react';

// The addresses of the app are the browser's own. Every link is a real one, so it also opens in a new tab, and the server
// hands out the page on every address. All that is added here: a plain click changes the page without loading it anew.
const listeners = new Set<() => void>();

/** "/people/" and "/people" are one address. */
export const plainPath = (path: string): string => path.replace(/\/+$/, '') || '/';

const now = () => plainPath(location.pathname);

function watch(tell: () => void): () => void {
  listeners.add(tell);
  addEventListener('popstate', tell);   // back and forward
  return () => {
    listeners.delete(tell);
    removeEventListener('popstate', tell);
  };
}

/** The address the page is on. It changes with a link, and with back and forward. */
export const useAddress = (): string => useSyncExternalStore(watch, now);

/** Opens a place of the app. */
export function open(path: string): void {
  if (path === now()) return;
  history.pushState(null, '', path);
  scrollTo(0, 0);
  for (const tell of listeners) tell();
}

/** What a link of the app needs: <Button {...linkTo('/people')}>. */
export const linkTo = (path: string) => ({
  href: path,
  onClick: (event: MouseEvent<HTMLElement>) => {
    // With another button or a key held down, a person wants a new tab or window. That is the browser's.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(path);
  },
});
