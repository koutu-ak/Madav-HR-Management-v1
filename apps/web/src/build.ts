import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wording } from '@madav-hr-management-v1/shared';
import react from '@vitejs/plugin-react';
import { build, type InlineConfig, type Plugin } from 'vite';
import { houseTheme } from './house-theme.ts';

/** How the page is made, for the build and for the tests. */
export const pageConfig: InlineConfig = {
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  envDir: false,
  logLevel: 'warn',
  plugins: [react(), houseTheme(), firstWords()],
};

/** Builds the page into a folder, which is emptied first. */
export async function buildPage(folder: string): Promise<void> {
  await build({ ...pageConfig, build: { outDir: path.resolve(folder), emptyOutDir: true } });
}

/** The words that stand there before the page's own program has arrived. They too come from the one place for wording. */
function firstWords(): Plugin {
  return {
    name: 'madav-first-words',
    transformIndexHtml: (html) => html.replace('%WORDS_APP_NAME%', wording.appName).replace('%WORDS_LOADING%', wording.loading),
  };
}
