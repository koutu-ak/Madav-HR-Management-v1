import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const computer = devices['Desktop Chrome'];
// As narrow as the phones people really have: what fits here fits on the wider ones.
const phone = { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } };

// The agent's container brings its own browser. Everywhere else it is the one Playwright installs.
const brought = '/opt/pw-browsers/chromium';
const onGitHub = Boolean(process.env.GITHUB_ACTIONS);

export default defineConfig({
  testMatch: '*.walk.ts',
  outputDir: 'results',
  fullyParallel: true,
  // A walk that fails once is red. The fault is found, never tried away.
  retries: 0,
  forbidOnly: onGitHub,
  reporter: onGitHub ? [['list'], ['github']] : 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    screenshot: { mode: 'only-on-failure', fullPage: true },
    launchOptions: fs.existsSync(brought) ? { executablePath: brought } : {},
  },
  projects: [
    { name: 'computer, light', use: { ...computer, colorScheme: 'light' } },
    { name: 'computer, dark', use: { ...computer, colorScheme: 'dark' } },
    { name: 'phone, light', use: { ...phone, colorScheme: 'light' } },
    { name: 'phone, dark', use: { ...phone, colorScheme: 'dark' } },
  ],
}, {
  // On GitHub a walk that is left out is red: this line takes the place of `reporter` above, and adds the one that looks for them.
  ...(onGitHub && { reporter: [['list'], ['github'], [fileURLToPath(new URL('./left-out.ts', import.meta.url))]] }),
});
