import { GREETING_PATH, wording } from '@madav-hr-management-v1/shared';
import { expect, walk } from './walk.ts';

walk('the greeting comes from the records, and the page says when they are away', async ({ page, app, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });

  await page.goto('/');
  await expect(page).toHaveTitle(wording.appName);
  await expect(title).toHaveText('Welcome to Madav HR.');
  await everyScreen.holds();

  await app.type('greeting Good morning, all.', /greeting is changed/);
  await page.reload();
  await expect(title).toHaveText('Good morning, all.');
  await everyScreen.holds();

  await everyScreen.expecting({ path: GREETING_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await page.reload();
    await expect(title).toHaveText(wording.away.title);
    await expect(page.getByText(wording.away.line)).toBeVisible();
    await everyScreen.holds();

    const opened = await page.evaluate(() => performance.timeOrigin);
    await app.type('back', /records are back/);
    await expect(title).toHaveText('Good morning, all.');
    expect(await page.evaluate(() => performance.timeOrigin), 'the page came back without a reload').toBe(opened);
  });
  await everyScreen.holds();
});
