import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { wording } from '@madav-hr-management-v1/shared';
import { chromium, type Page } from '@playwright/test';
import { watchEveryScreen } from './every-screen.ts';
import { expect, walk } from './walk.ts';

const other = { light: 'dark', dark: 'light' } as const;
const words = { light: wording.face.toLight, dark: wording.face.toDark };
const canvas = { light: 'rgb(252, 251, 248)', dark: 'rgb(23, 21, 18)' };
const change = (page: Page, to: 'light' | 'dark') => page.getByRole('button', { name: words[to] });
const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

walk('the chosen face is still there after the browser was closed', async ({ page, app, colorScheme, everyScreen }, info) => {
  await page.goto('/');
  await expect(change(page, other[colorScheme === 'dark' ? 'dark' : 'light'])).toBeVisible();

  const own = colorScheme === 'dark' ? 'dark' : 'light';
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-browser-'));
  const { launchOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use;
  const browser = () => chromium.launchPersistentContext(folder, { ...launchOptions, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, colorScheme: own, baseURL: app.address });
  try {
    const before = await browser();
    try {
      const first = before.pages()[0] ?? await before.newPage();
      const holds = watchEveryScreen(before, first, own);
      await first.goto('/people');
      await expect(change(first, other[own])).toBeInViewport({ ratio: 1 });
      await holds.holds();
      await change(first, other[own]).click();
      holds.chooses(other[own]);
      await expect(change(first, own)).toBeVisible();
      await holds.holds();
    } finally { await before.close(); }

    const after = await browser();
    try {
      const again = after.pages()[0] ?? await after.newPage();
      const holds = watchEveryScreen(after, again, other[own]);
      await again.goto('/');
      await expect(change(again, own)).toBeVisible();
      await holds.holds();
    } finally { await after.close(); }
  } finally { await fs.rm(folder, { recursive: true, force: true }); }
  await everyScreen.holds();
});

walk('the page never shows the wrong face first', async ({ page, colorScheme, everyScreen }) => {
  const own = colorScheme === 'dark' ? 'dark' : 'light';
  await page.goto('/');
  await change(page, other[own]).click();
  everyScreen.chooses(other[own]);
  // The page is whole before it is loaded anew: the browser breaks off what is still on its way.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome to Madav HR.');
  await everyScreen.holds();

  // The program of the page is held back: what is drawn before it is there has the chosen face already.
  let letGo = () => {};
  const held = new Promise<void>((resolve) => { letGo = resolve; });
  await page.route('**/assets/*.js', async (route) => { await held; await route.continue(); });
  await page.reload({ waitUntil: 'commit' });
  await expect(page.getByText(wording.loading)).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  expect(await ground(page)).toBe(canvas[other[own]]);
  letGo();
  await expect(change(page, own)).toBeVisible();
});

walk("until somebody has chosen, the computer's own setting holds, and then the choice", async ({ page, colorScheme, everyScreen }) => {
  const own = colorScheme === 'dark' ? 'dark' : 'light';
  await page.goto('/');
  await expect(change(page, other[own])).toBeVisible();
  await page.emulateMedia({ colorScheme: other[own] });
  everyScreen.chooses(other[own]);
  await expect(change(page, own)).toBeVisible();
  await everyScreen.holds();

  await change(page, own).click();
  everyScreen.chooses(own);
  await everyScreen.holds();
  await page.reload();
  await expect(change(page, other[own])).toBeVisible();
  await everyScreen.holds();
});

walk('where the browser refuses to keep the choice, the switch still works', async ({ page, colorScheme, everyScreen }) => {
  const own = colorScheme === 'dark' ? 'dark' : 'light';
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
  });
  await page.goto('/');
  await change(page, other[own]).click();
  everyScreen.chooses(other[own]);
  await expect(change(page, own)).toBeVisible();
  await everyScreen.holds();
  await page.reload();
  everyScreen.chooses(own);
  await expect(change(page, other[own])).toBeVisible();
});
