import { TRIAL_ADDRESS, wording } from '@madav-hr-management-v1/shared';
import { startApp, type App } from './app.ts';
import { codeFor } from './people.ts';
import { expect, walk as anyWalk } from './walk.ts';

const words = wording.trial;
const walk = anyWalk.extend<{ app: App }>({
  app: async ({}, use) => {
    process.env.TRY_AS = 'trial';
    const starting = startApp();
    delete process.env.TRY_AS;
    const app = await starting;
    await use(app);
    await app.stop();
  },
});
walk.use({ as: null, httpCredentials: { username: 'trying', password: 'for-trying-only' } });

walk('in the trial version one chooses somebody, signs in as them with the code from the trial emails, and goes over to somebody else', async ({ page, context, app, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });
  const signIn = async (person: string, address: string) => {
    await page.getByLabel(words.person).selectOption({ label: person });
    await expect(page.getByText(words.address(person.split(',')[0] ?? '', address))).toBeVisible();
    await everyScreen.holds();
    await page.getByRole('button', { name: words.signIn }).click();
    await expect(title).toHaveText(wording.signIn.title);
    await expect(page.getByLabel(wording.signIn.address)).toHaveValue(address);
    await everyScreen.holds();
    await page.getByRole('button', { name: wording.signIn.ask }).click();
    await page.getByLabel(wording.signIn.code, { exact: true }).fill(await codeFor(context.request, app.address, address));
    await page.getByRole('button', { name: wording.signIn.enter, exact: true }).click();
    await expect(title).toHaveText('Welcome to Madav HR.');
    await everyScreen.holds();
  };
  // The quiet line stands over the sign-in too, and leads to the page.
  await page.goto('/people');
  await expect(title).toHaveText(wording.signIn.title);
  await expect(page.getByText(words.line)).toBeVisible();
  await page.getByRole('link', { name: words.open }).click();
  await expect(title).toHaveText(words.title);
  await expect(page.getByRole('link', { name: words.company })).toHaveCount(0);
  await signIn('Chen Example, Seven Kites Travel', 'chen@example.com');

  await page.goto(TRIAL_ADDRESS);
  await expect(page.getByText(words.of('Seven Kites Travel'))).toBeVisible();
  await expect(page.getByLabel(words.person)).toHaveValue(/.+/);
  await everyScreen.holds();
  await page.getByRole('link', { name: words.company }).click();
  await expect(title).toHaveText('Seven Kites Travel');
  await page.goBack();
  await page.getByRole('link', { name: words.log, exact: true }).click();
  await expect(page.getByText(/Chen Example, on /).first()).toBeVisible();
  await everyScreen.holds();

  await page.goto(TRIAL_ADDRESS);
  await signIn('Amina Example, Paper Lantern Bakery', 'amina@example.com');
  await expect(page.getByRole('link', { name: wording.account.open('Amina Example') })).toBeVisible();
});
