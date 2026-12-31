import type { Face } from '@madav-hr-management-v1/ui';
import { useSyncExternalStore } from 'react';

// The face somebody has chosen stands as data-theme on the page's root, and is kept in this browser.
// While there is none, the computer's or phone's own setting holds, also when it changes.
const KEPT = 'madav-hr-face';

/** Runs in the page's head, before anything is drawn, so that the page never shows the wrong face first. */
export const firstFace = `try {
  const kept = localStorage.getItem('${KEPT}');
  if (kept === 'light' || kept === 'dark') document.documentElement.dataset.theme = kept;
} catch { /* the browser keeps nothing: its own setting holds */ }`;

export function chooseFace(face: Face): void {
  document.documentElement.dataset.theme = face;
  try { localStorage.setItem(KEPT, face); } catch { /* the choice holds until the page is closed */ }
}

const setting = () => matchMedia('(prefers-color-scheme: light)');

const now = (): Face => {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return setting().matches ? 'light' : 'dark';
};

function watch(tell: () => void): () => void {
  const chosen = new MutationObserver(tell);
  chosen.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const own = setting();
  own.addEventListener('change', tell);
  return () => {
    chosen.disconnect();
    own.removeEventListener('change', tell);
  };
}

/** The face the page shows now. */
export const useFace = (): Face => useSyncExternalStore(watch, now);
