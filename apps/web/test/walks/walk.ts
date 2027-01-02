// What every walk begins with: import { expect, walk } from './walk.ts';
import fs from 'node:fs/promises';
import { test } from '@playwright/test';
import { startApp, type App } from './app.ts';
import { watchEveryScreen, type EveryScreen } from './every-screen.ts';

export { expect } from '@playwright/test';

/** One walk, as a person: `page` is the browser, `app` the window with `npm start`, `everyScreen` what every screen must hold. */
export const walk = test.extend<{ as: 'trial' | undefined; app: App; everyScreen: EveryScreen }>({
  // walk.use({ as: 'trial' }) in a file: its walks open the trial version.
  as: [undefined, { option: true }],
  app: async ({ as }, use) => {
    const app = await startApp(as);
    await use(app);
    await app.stop();
  },
  baseURL: async ({ app }, use) => use(app.address),
  everyScreen: [async ({ app, context, page, colorScheme }, use, info) => {
    const everyScreen = watchEveryScreen(context, page, colorScheme === 'dark' ? 'dark' : 'light');
    try {
      await use(everyScreen);
      if (info.status === info.expectedStatus) await everyScreen.holds();
    } finally {
      // Kept beside the picture when the walk is red. Playwright clears the folder at the next run.
      const file = info.outputPath('what-was-said.txt');
      await fs.writeFile(file, `${page.url()}\n\nThe page:\n${everyScreen.said()}\n\nThe app:\n${app.said()}`);
    }
  }, { auto: true }],
});
