import { GREETING_PATH, NEXT_PATH, SETTINGS_ADDRESS, SETTINGS_PATH, wording } from '@madav-hr-management-v1/shared';
import { expect, walk } from './walk.ts';

const words = wording.settings;

walk('the first person changes the country and what follows from it, finds it in the log, and hands over to somebody else', async ({ page, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });
  await page.goto('/');
  await page.getByRole('link', { name: wording.next.settings }).click();
  await expect(title).toHaveText(words.title);
  await expect(page.getByLabel(words.setting.currency)).toHaveValue('GBP');
  await page.getByRole('button', { name: words.changeCountry }).click();
  await page.getByLabel(wording.setUp.field.search).fill('japan');
  await everyScreen.holds();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(words.setting.currency)).toHaveValue('JPY');
  await expect(page.getByLabel(words.setting.zone)).toHaveValue('Asia/Tokyo');
  await expect(page.getByRole('status')).toHaveText(words.saved);
  await page.getByLabel(words.setting.currency).selectOption('USD');
  await expect(page.getByRole('status')).toHaveText(words.saved);
  await expect(page.getByLabel(words.setting.currency)).toHaveValue('USD');
  await everyScreen.holds();
  await page.reload();
  await expect(page.getByLabel(words.setting.currency)).toHaveValue('USD');
  await page.getByLabel(words.setting.name, { exact: true }).fill('Paper Lantern & Co');
  await page.getByRole('button', { name: words.saveOf(words.setting.name), exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(words.saved);
  await everyScreen.holds();

  await page.goto('/log');
  await expect(page.getByText(wording.log.settingChanged(words.setting.currency))).toBeVisible();
  await expect(page.getByText(wording.log.settingChanged(words.setting.country))).toBeVisible();
  await everyScreen.holds();

  await page.goto(SETTINGS_ADDRESS);
  await page.getByRole('button', { name: words.handOver }).click();
  await expect(page.getByRole('alert')).toHaveText(words.wrongPerson);
  await page.getByLabel(words.to).selectOption({ label: 'Bo Example' });
  await page.getByRole('button', { name: words.handOver }).click();
  await expect(page.getByText(words.handedOver('Bo Example'))).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('link', { name: wording.notThere.back }).click();
  await expect(title).toHaveText('Welcome to Madav HR.');
  await expect(page.getByRole('heading', { name: wording.next.title })).toHaveCount(0);
  await everyScreen.holds();
  await everyScreen.expecting({ path: SETTINGS_PATH, status: 404 }, async () => {
    await page.goto(SETTINGS_ADDRESS);
    await expect(title).toHaveText(wording.notThere.title);
    await everyScreen.holds();
  });
});

walk('Home stands there whole: the greeting waits for the list of what comes next, and not for long', async ({ page, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });
  const list = page.getByRole('heading', { name: wording.next.title });
  let release = (): void => undefined;
  await page.route(`**${NEXT_PATH}`, async (route) => { await new Promise<void>((go) => { release = go; }); await route.continue(); });
  const greeted = page.waitForResponse(`**${GREETING_PATH}`);
  const asked = page.waitForRequest(`**${NEXT_PATH}`);
  await page.goto('/', { waitUntil: 'commit' });
  await greeted;
  await asked;
  await expect(title).toHaveCount(0);
  // No answer comes. Then Home is there without it, and the list comes when it can.
  await expect(title).toHaveText('Welcome to Madav HR.');
  await expect(list).toHaveCount(0);
  release();
  await expect(list).toBeVisible();
  await everyScreen.holds();
});
