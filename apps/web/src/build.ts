import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { language, wording } from '@madav-hr-management-v1/shared';
import react from '@vitejs/plugin-react';
import { build, type InlineConfig, type Plugin } from 'vite';
import { firstFace } from './face.ts';
import { houseTheme } from './house-theme.ts';

/** How the page is made, for the build and for the tests. */
export const pageConfig: InlineConfig = {
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  envDir: false,
  logLevel: 'warn',
  plugins: [react(), houseTheme(), beforeTheProgram()],
};

/**
 * Builds the page into a folder, which is emptied first. It is always the real page, as people get it:
 * with NODE_ENV=development around it, Vite would take React's slower version for building it.
 */
export async function buildPage(folder: string): Promise<void> {
  const { NODE_ENV } = process.env;
  process.env.NODE_ENV = 'production';
  try { await build({ ...pageConfig, mode: 'production', build: { outDir: path.resolve(folder), emptyOutDir: true } }); } finally {
    if (NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = NODE_ENV;
  }
}

/** What stands there before the page's own program has arrived: the first words, from the one place for wording, and the face somebody has chosen. */
function beforeTheProgram(): Plugin {
  const words: Record<string, string> = {
    '%WORDS_LANGUAGE%': language.code,
    '%WORDS_DIRECTION%': language.direction,
    '%WORDS_APP_NAME%': wording.appName,
    '%WORDS_LOADING%': wording.loading,
  };
  return {
    name: 'madav-before-the-program',
    transformIndexHtml: (html) => ({
      html: html.replace(/%WORDS_\w+%/g, (name) => words[name] ?? name),
      tags: [{ tag: 'script', children: firstFace, injectTo: 'head-prepend' }],
    }),
  };
}
