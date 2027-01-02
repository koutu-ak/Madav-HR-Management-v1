import { TRIAL_ADDRESS, TRIAL_PATH, wording } from '@madav-hr-management-v1/shared';
import { startApp, type App } from './app.ts';
import { expect, walk as anyWalk } from './walk.ts';

const words = wording.trial;
/** A walk through the trial version: the same as any other, and `npm start` is told by TRY_AS to start that one. */
const walk = anyWalk.extend<{ app: App }>({
  app: async ({}, use) => {
    // The program takes over what stands around it at the moment it is started. So this is there for that moment alone.
    process.env.TRY_AS = 'trial';
    const starting = startApp();
    delete process.env.TRY_AS;
    const app = await starting;
    await use(app);
    await app.stop();
  },
});
// As the window of the trial version names them.
walk.use({ httpCredentials: { username: 'trying', password: 'for-trying-only' } });

walk('the trial version says on every screen what it is, one is somebody there, and the day goes forward and back', async ({ page, everyScreen }) => {
  await page.goto('/people');
  await expect(page.getByText(words.line)).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('link', { name: words.open }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.title);
  await expect(page).toHaveTitle(wording.tab(words.name));
  await expect(page.getByRole('link', { name: words.log })).toHaveCount(0);

  await page.getByLabel(words.person).selectOption({ label: 'Chen Example, Seven Kites Travel' });
  await expect(page.getByRole('link', { name: words.company })).toBeVisible();
  const field = page.getByLabel(words.goTo);
  await page.getByRole('button', { name: words.move }).click();
  await expect(page.getByText(words.wrongDay)).toBeVisible();
  await everyScreen.holds();
  const { day, said } = await page.evaluate(() => {
    const then = new Date();
    then.setDate(then.getDate() + 31);
    const two = (part: number) => String(part).padStart(2, '0');
    return { day: `${then.getFullYear()}-${two(then.getMonth() + 1)}-${two(then.getDate())}`, said: then.toLocaleDateString('en', { dateStyle: 'long' }) };
  });
  await field.fill(day);
  await page.getByRole('button', { name: words.move }).click();
  await expect(page.getByText(words.ahead(said, '31', false))).toBeVisible();
  await expect(page.getByText(words.wrongDay)).toHaveCount(0);
  await expect(page.getByText(words.day(said))).toBeVisible();
  await everyScreen.holds();

  // The log of one's own company is there, and the line stands over it too.
  await page.getByRole('link', { name: words.log }).click();
  await expect(page.getByText(/Chen Example, on /).first()).toBeVisible();
  await expect(page.getByText(words.day(said))).toBeVisible();
  await everyScreen.holds();
  await page.goBack();
  await page.getByRole('button', { name: words.back }).click();
  await expect(page.getByText(/, as outside\.$/)).toBeVisible();
  await expect(page.getByText(words.day(said))).toHaveCount(0);
});

walk('the records of the trial version go away: it is said, and the page comes back by itself', async ({ page, app, everyScreen }) => {
  await everyScreen.expecting({ path: TRIAL_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await page.goto(TRIAL_ADDRESS);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.away.title);
    await expect(page.getByText(words.line)).toBeVisible();
    await everyScreen.holds();
    await app.type('back', /records are back/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.title);
  });
});
