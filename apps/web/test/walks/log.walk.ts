import { COMPANY_HEADER, LOG_KEEP_PATH, LOG_PATH, PERSON_HEADER, wording } from '@madav-hr-management-v1/shared';
import type { Page } from '@playwright/test';
import { bothAct, goesOver, signInAs } from './people.ts';
import { expect, walk } from './walk.ts';

walk.use({ as: null });

const words = wording.log;
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const line = (page: Page, ...said: (string | RegExp)[]) => said.reduce((found, one) => found.filter({ hasText: one }), page.getByRole('listitem').filter({ hasNot: page.getByRole('link') }));

walk('somebody signs in and opens the log: the sign-in stands there with its time, and the search finds it by person, by day and by kind', async ({ page, browser, context, app, everyScreen }) => {
  // Nobody is signed in, so there is no log.
  await page.goto('/log');
  await expect(title(page)).toHaveText(wording.signIn.title);
  await expect(page).toHaveTitle(wording.tab(wording.signIn.name));
  await everyScreen.holds();
  await signInAs(context, app.address, 'amina@example.com');
  await page.goto('/log');
  await expect(title(page)).toHaveText(words.title);
  await expect(page).toHaveTitle(wording.tab(words.name));
  const today = await page.evaluate(() => new Date().toLocaleDateString('en', { dateStyle: 'medium' }));
  await expect(line(page, words.kind['signed-in'], 'Amina Example')).toContainText(new RegExp(`${today}, \\d+:\\d\\d:\\d\\d`));
  await everyScreen.holds();

  const other = await browser.newContext({ baseURL: app.address });
  try {
    await signInAs(other, app.address, 'bo@example.com');
    const his = await other.newPage();
    await his.goto('/log');
    await expect(title(his), 'only the first person of a company sees it yet').toHaveText(wording.notThere.title);
    await expect(his).toHaveTitle(wording.tab(wording.notThere.name));
  } finally { await other.close(); }
  await page.reload();
  await expect(line(page, words.kind['signed-in'])).toHaveCount(2);
  await expect(line(page, words.kind['signed-in']).first()).toContainText('Bo Example');

  await page.getByLabel(words.search.person).fill('ami');
  await expect(line(page, words.kind['signed-in'])).toHaveCount(1);
  await expect(line(page, 'Amina Example')).toBeVisible();
  await everyScreen.holds();
  await page.getByLabel(words.search.person).fill('nobody');
  await expect(page.getByText(words.notFound)).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('button', { name: words.search.clear }).click();
  await expect(line(page, words.kind['signed-in'])).toHaveCount(2);

  await page.getByLabel(words.search.day).fill(await page.evaluate(() => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-'); }));
  await expect(line(page, words.kind['signed-in'])).toHaveCount(2);
  await page.getByLabel(words.search.day).fill('2001-01-01');
  await expect(page.getByText(words.notFound)).toBeVisible();
  await page.getByRole('button', { name: words.search.clear }).click();
  await page.getByLabel(words.search.kind).selectOption(words.kind['log-keep-changed']);
  await expect(page.getByText(words.notFound)).toBeVisible();
  await page.getByLabel(words.search.kind).selectOption(words.kind['signed-in']);
  await expect(line(page, words.kind['signed-in'])).toHaveCount(2);

  // The other company has a log of its own.
  await signInAs(context, app.address, 'chen@example.com');
  await page.reload();
  await expect(line(page, words.kind['signed-in'])).toHaveCount(1);
  await expect(page.getByText(/Amina|Bo Example/)).toHaveCount(0);
});

walk('the log is made shorter: the page says from when it counts, it stands in the log, and it can be taken back', async ({ page, context, app, everyScreen }) => {
  await signInAs(context, app.address, 'amina@example.com');
  await page.goto('/log');
  const kept = page.getByLabel(words.keepFor);
  await expect(kept).toHaveValue('24');
  await kept.selectOption('1 year');
  await page.getByRole('button', { name: words.keepChange, exact: true }).click();
  const from = await page.evaluate(() => { const day = new Date(); day.setDate(day.getDate() + 30); return day.toLocaleDateString('en', { dateStyle: 'long' }); });
  await expect(page.getByText(words.keepWaits('1 year', from))).toBeVisible();
  await expect(line(page, words.kind['log-keep-changed'], 'Amina Example')).toContainText(words.keepChanged('1 year', '2 years', from));
  await everyScreen.holds();

  await kept.selectOption('2 years');
  await page.getByRole('button', { name: words.keepChange, exact: true }).click();
  await expect(page.getByText(words.keepWaits('1 year', from))).toHaveCount(0);
  await expect(line(page, words.kind['log-keep-changed'])).toHaveCount(2);

  // It cannot be written: nothing is changed, and the person is told to try again.
  await everyScreen.expecting({ path: LOG_KEEP_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await kept.selectOption('5 years');
    await page.getByRole('button', { name: words.keepChange, exact: true }).click();
    await expect(page.getByText(words.notDone)).toBeVisible();
    await everyScreen.holds();
  });
  await app.type('back', /records are back/);
  await page.getByRole('button', { name: words.keepChange, exact: true }).click();
  await expect(line(page, words.kind['log-keep-changed'])).toHaveCount(3);
  await expect(page.getByText(words.notDone)).toHaveCount(0);
  await expect(kept).toHaveValue('60');
});

walk('a long log shows itself bit by bit as one goes down, and says when the records are away', async ({ page, context, app, everyScreen }) => {
  await signInAs(context, app.address, 'amina@example.com');
  await goesOver(app.address, 60);
  await page.goto('/log');
  await expect(line(page, words.kind['signed-in'])).toHaveCount(50);
  await line(page, words.kind['signed-in']).last().scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 2000);
  await expect(line(page, words.kind['signed-in'])).toHaveCount(61);
  await expect(page.getByRole('button', { name: words.more })).toHaveCount(0);
  await everyScreen.holds();
  await everyScreen.expecting({ path: LOG_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await page.goto('/log');
    await expect(title(page)).toHaveText(wording.away.title);
    await everyScreen.holds();
    await app.type('back', /records are back/);
    await expect(line(page, words.kind['signed-in'])).toHaveCount(50);
  });
});

walk('a line is changed from outside: it is refused, and what the mightiest changes is found', async ({ page, context, app }) => {
  await app.type('forge', /There is no company/);
  await signInAs(context, app.address, 'amina@example.com');
  await app.type('forge Paper Lantern Bakery', /The app itself is refused: permission denied for table log\s+The owner of the tables is refused: Nobody changes the log[^]*is not whole: line 1 was changed[^]*is whole\. Every line is as it was written: 1\./);
  await app.type('check Paper Lantern Bakery', /The log of Paper Lantern Bakery is whole/);
  await page.goto('/log');
  await expect(line(page, words.kind['signed-in'])).toHaveCount(1);
});

walk('the answer to a change is lost on its way: nobody says that nothing was changed, and the page and its field show what holds, done or not', async ({ page, context, app, everyScreen }) => {
  await signInAs(context, app.address, 'amina@example.com');
  await page.goto('/log');
  const kept = page.getByLabel(words.keepFor);
  const lost = async (how: string, reaches: (send: () => Promise<unknown>) => Promise<unknown>) => {
    await everyScreen.holds();
    await page.route(`**${LOG_KEEP_PATH}`, async (route) => {
      const data: unknown = route.request().postDataJSON();
      await reaches(() => page.request.put(LOG_KEEP_PATH, { data, headers: { origin: app.address, [COMPANY_HEADER]: route.request().headers()[COMPANY_HEADER] ?? '', [PERSON_HEADER]: route.request().headers()[PERSON_HEADER] ?? '' } }));
      await route.abort();
    }, { times: 1 });
    await kept.selectOption(how);
    await page.getByRole('button', { name: words.keepChange, exact: true }).click();
    // It asks at once, and says what holds only when a later answer is the same.
    await expect(page.getByText(words.inDoubt)).toBeVisible();
    await expect(page.getByText(words.asked)).toHaveCount(0);
    // Nothing new can be chosen until it is known what holds.
    await expect(kept).toBeDisabled();
    await expect(page.getByRole('button', { name: words.keepChange, exact: true })).toHaveCount(0);
    await everyScreen.holds().catch((fault: Error) => expect(fault.message).toContain('A request failed'));
  };
  const holds = async (value: string, many: number) => {
    await expect(page.getByText(words.asked)).toBeVisible();
    await expect(kept).toHaveValue(value);
    await expect(page.getByText(words.notDone)).toHaveCount(0);
    await expect(line(page, words.kind['log-keep-changed'])).toHaveCount(many);
  };
  // The server does it, and the browser never hears of it.
  await lost('5 years', (send) => send());
  await holds('60', 1);
  // It never reached the server.
  await lost('3 years', async () => undefined);
  await holds('60', 1);
  // The server is still at work when the page asks for the first time.
  await lost('1 year', async (send) => { setTimeout(() => { void send(); }, 2000); });
  await expect(kept).toHaveValue('60');
  await holds('12', 2);
  // Something new is chosen. That is a wish, and nobody says that it holds.
  await expect(kept).toBeEnabled();
  await kept.selectOption('3 years');
  await expect(page.getByText(words.asked)).toHaveCount(0);
  await page.getByRole('button', { name: words.keepChange, exact: true }).click();
  await expect(line(page, words.kind['log-keep-changed'])).toHaveCount(3);
  await expect(kept).toHaveValue('36');
  await expect(page.getByText(words.asked)).toHaveCount(0);
});

walk('somebody goes on in the old lines while a new search is on its way: only what fits the search is left', async ({ page, context, app }) => {
  await signInAs(context, app.address, 'amina@example.com');
  await bothAct(app.address, 30);
  // The press alone asks for more here, so that it happens at the very moment that is tried.
  await page.addInitScript(() => { Object.assign(window, { IntersectionObserver: class { observe() { /* never */ } disconnect() { /* never */ } } }); });
  await page.goto('/log');
  await expect(line(page, /^/)).toHaveCount(50);
  // Older lines are slow to come. The search itself is a little quicker.
  await page.route((url) => url.pathname === LOG_PATH && url.searchParams.has('person'), async (route) => {
    await new Promise((next) => { setTimeout(next, new URL(route.request().url()).searchParams.has('before') ? 1500 : 700); });
    await route.continue();
  });
  await page.getByLabel(words.search.person).fill('eli');
  await page.waitForRequest((request) => request.url().includes('person=eli'));
  await page.getByRole('button', { name: words.more }).click();
  await expect(line(page, words.kind['signed-in'])).toHaveCount(30);
  await page.waitForTimeout(2000);
  await expect(line(page, words.kind['signed-in'])).toHaveCount(30);
  await expect(line(page, 'Amina Example')).toHaveCount(0);
});
