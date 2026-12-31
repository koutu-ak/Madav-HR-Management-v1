import { GREETING_PATH, wording } from '@madav-hr-management-v1/shared';
import { expect, walk } from './walk.ts';

walk('an address that does not exist shows a friendly page with the way back', async ({ page, everyScreen }) => {
  await page.goto('/nowhere/at/all?from=an-old-mail');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.notThere.title);
  await expect(page.getByText(wording.notThere.line)).toBeVisible();
  await expect(page).toHaveTitle(wording.tab(wording.notThere.name));
  await expect(page.locator('nav [aria-current]')).toHaveCount(0);
  await everyScreen.holds();
  await page.getByRole('link', { name: wording.notThere.back }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome to Madav HR.');

  const asked = await page.request.get('/api/nothing', { headers: { accept: 'text/html' } });
  expect(asked.status()).toBe(404);
});

walk('a screen that breaks says so, and the menu still works', async ({ page, app, isMobile, everyScreen }) => {
  const words = 'Break on purpose.';
  await app.type(`greeting ${words}`, /greeting is changed/);
  // No screen of the app breaks by itself. This one does, because the browser fails it while it draws these words.
  await page.addInitScript((bad) => {
    const trim = String.prototype.trim;
    String.prototype.trim = function broken() {
      if (String(this) === bad && !('mended' in window)) throw new Error('broken on purpose');
      return trim.call(this);
    };
  }, words);
  const title = page.getByRole('heading', { level: 1 });
  const isBroken = async () => {
    await expect(title).toHaveText(wording.broken.title);
    await expect(page.getByText(wording.broken.line)).toBeVisible();
    await expect(everyScreen.holds()).rejects.toThrow(/console has an error: .*broken on purpose/);
    await everyScreen.holds();   // beside the fault itself, the screen is as every other
  };
  await page.goto('/');
  await isBroken();
  if (isMobile) await page.getByRole('button', { name: wording.menu.open }).click();
  await page.getByRole('link', { name: 'People' }).click();
  await expect(page).toHaveTitle(wording.tab('People'));
  await expect(title).not.toHaveText(wording.broken.title);
  await everyScreen.holds();
  await page.goBack();
  await isBroken();
  await page.evaluate(() => { Object.assign(window, { mended: true }); });
  await page.getByRole('button', { name: wording.broken.again }).click();
  await expect(title).toHaveText(words);
});

walk('while the answer is on its way, the page says so', async ({ page }) => {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => { letGo = resolve; });
  await page.route(`**${GREETING_PATH}`, async (route) => { await held; await route.continue(); });
  await page.goto('/');
  await expect(page.getByRole('main')).toHaveText(wording.loading);
  await expect(page.getByRole('button', { name: /mode/ })).toBeVisible();
  letGo();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome to Madav HR.');
});

walk('when the fonts do not load, the words can still be read', async ({ page, isMobile, everyScreen }) => {
  await page.route('**/*.woff2', (route) => route.abort());
  await page.goto('/people');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: wording.menu.open }).click();
  await expect(page.getByRole('link', { name: 'Bring in staff' })).toBeVisible();
  await expect(everyScreen.holds()).rejects.toThrow(/request failed: GET .*\.woff2/);
  const fonts = await page.evaluate(() => [...document.fonts].map((one) => [one.status, one.display]));
  expect(fonts.some(([status]) => status === 'error')).toBe(true);
  expect(fonts.every(([status, display]) => status !== 'loaded' && display === 'swap')).toBe(true);
  await everyScreen.holds();   // in the browser's own font: nothing too wide, and all of it to be read
});
