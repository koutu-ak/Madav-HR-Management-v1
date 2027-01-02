import { shapeEmail } from '@madav-hr-management-v1/server';
import { TRIAL_EMAILS_PATH, WATCH_PATH, wording, type TrialEmailsAnswer, type WatchAnswer } from '@madav-hr-management-v1/shared';
import type { Page } from '@playwright/test';
import { signInAs } from './people.ts';
import { expect, walk } from './walk.ts';

walk.use({ as: null });   // the page is open to everybody, and begins without an email

const words = wording.trialEmails;
const test = wording.email.test;
const line = (page: Page, ...said: string[]) => said.reduce((found, one) => found.filter({ hasText: one }), page.getByRole('listitem').filter({ hasNot: page.getByRole('link') }));
const email = (page: Page) => page.frameLocator(`iframe[title="${words.shown}"]`);
const ask = (page: Page) => page.getByRole('button', { name: words.ask }).click();

walk('somebody asks for a test email: it stands on the page within seconds, as it looks, and in plain text', async ({ page, everyScreen, colorScheme }) => {
  await page.goto('/trial-emails');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(words.title);
  await expect(page).toHaveTitle(wording.tab(words.name));
  await expect(page.getByText(words.line)).toBeVisible();
  await expect(page.getByText(words.none)).toBeVisible();
  await everyScreen.holds();

  await ask(page);
  await expect(line(page, test.subject, 'somebody@example.com', words.state.sent)).toHaveCount(1, { timeout: 5000 });
  await expect(email(page).getByRole('heading', { name: test.title })).toBeVisible();
  // All of it can be seen without going down inside it, no part is beyond the edge, and the logo is there.
  const seen = () => email(page).locator('body').evaluate((body) => ({
    whole: body.scrollHeight <= innerHeight, wide: body.scrollWidth > innerWidth, logo: [...body.querySelectorAll('img')].every((one) => one.complete && one.naturalWidth > 0),
    ground: getComputedStyle(body).backgroundColor,
  }));
  await expect.poll(seen).toMatchObject({ whole: true, wide: false, logo: true });
  // It wears the same face as the page, and changes with it.
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect((await seen()).ground).toBe(await ground());
  const before = await ground();
  await everyScreen.holds();
  await page.getByRole('button', { name: colorScheme === 'dark' ? wording.face.toLight : wording.face.toDark }).click();
  everyScreen.chooses(colorScheme === 'dark' ? 'light' : 'dark');
  await expect.poll(async () => (await seen()).ground).not.toBe(before);
  expect((await seen()).ground).toBe(await ground());
  await everyScreen.holds();

  await page.getByLabel(words.form).selectOption(words.plain);
  await expect(page.getByText(wording.email.foot)).toBeVisible();
  await everyScreen.holds();
});

walk('an email with very long words: it breaks them, and neither it nor the page gets wider than the screen', async ({ page, app, everyScreen }) => {
  // Such as a name or an address that somebody typed without a break. It stands at every place of an email that holds words.
  const long = 'Example'.repeat(12);
  const letter = shapeEmail({ subject: long, title: `${long} ${long}.`, lines: [long], code: 'Code'.repeat(20), link: { words: long, address: `https://example.com/${long}` } }, { foot: long, logo: wording.appName });
  await app.type('email somebody@example.com', /is asked for/);
  await page.route(`**${TRIAL_EMAILS_PATH}`, async (route) => {
    const answer = await route.fetch();
    const all = await answer.json() as Extract<TrialEmailsAnswer, { state: 'emails' }>;
    await route.fulfill({ response: answer, json: { ...all, emails: all.emails.map((one) => ({ ...one, content: letter })) } });
  });
  await page.goto('/trial-emails');
  await expect(email(page).getByRole('link', { name: long })).toBeVisible();
  const beyond = () => email(page).locator('body').evaluate((body) => [...body.querySelectorAll('*')].filter((one) => one.getBoundingClientRect().right > innerWidth).map((one) => one.tagName));
  expect(await beyond()).toEqual([]);
  await everyScreen.holds();
  // It asks again every few seconds. What is on its way comes to its end.
  await page.unroute(`**${TRIAL_EMAILS_PATH}`);
});

walk('sending is switched off: what is asked for waits, and goes out once when it is on again', async ({ page, app, everyScreen }) => {
  await app.type('emails off', /Emails are not sent now/);
  await page.goto('/trial-emails');
  await ask(page);
  await expect(line(page, words.state.waiting)).toHaveCount(1);
  await expect(page.getByText(words.waiting('1', true))).toBeVisible();
  await everyScreen.holds();
  await app.type('emails on', /Emails are sent again/);
  await expect(line(page, words.state.sent)).toHaveCount(1);
  await expect(line(page, test.subject)).toHaveCount(1);
  await expect(page.getByText(words.waiting('1', true))).toHaveCount(0);
});

walk('an address that does not exist is marked, the owner hears of a shorter log, and each email can be opened', async ({ page, context, app, everyScreen }) => {
  await app.type('email nobody@example.com', /A test email to nobody@example\.com is asked for/);
  await signInAs(context, app.address, 'amina@example.com');
  await page.goto('/log');
  await page.getByLabel(wording.log.keepFor).selectOption('1 year');
  await page.getByRole('button', { name: wording.log.keepChange, exact: true }).click();
  await expect(page.getByText(wording.log.keepWaitsLine('2 years'))).toBeVisible();
  await everyScreen.holds();

  await page.goto('/trial-emails');
  await expect(line(page, 'nobody@example.com', words.state['no-such-address'])).toHaveCount(1);
  await expect(line(page, wording.email.logKeepShorter.subject, 'amina@example.com', words.state.sent)).toHaveCount(1);
  await expect(email(page).getByText(/^Amina Example has changed/)).toBeVisible();
  await page.getByRole('button', { name: words.openOf(test.subject, 'nobody@example.com') }).click();
  await expect(email(page).getByRole('heading', { name: test.title })).toBeVisible();
  await everyScreen.holds();
});

walk('the records are away: the page says so and finds them again, and the alarm stands there once', async ({ page, context, app, everyScreen }) => {
  await page.goto('/trial-emails');
  await expect(page.getByText(words.none)).toBeVisible();
  await everyScreen.holds();
  // Only who is signed in may ask how the app is, and this server has to have seen them before the records go.
  await signInAs(context, app.address, 'amina@example.com');
  await page.request.get(WATCH_PATH);
  await everyScreen.expecting({ path: TRIAL_EMAILS_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.away.title);
    await everyScreen.holds();
    // It is an alarm only when it lasts.
    await expect.poll(async () => (await (await page.request.get(WATCH_PATH)).json() as WatchAnswer).alarms.length, { timeout: 60_000 }).toBe(1);
    await app.type('back', /records are back/);
    await expect(line(page, wording.watch.alarm['app-down'], 'alarms@example.com', words.state.sent)).toHaveCount(1, { timeout: 30_000 });
  });
  await everyScreen.holds();
});
