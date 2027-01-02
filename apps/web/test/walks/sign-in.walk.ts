import { COMPANY_HEADER, LOG_KEEP_PATH, LOG_PATH, SIGN_IN_CODE_PATH, SIGN_IN_PATH, SIGN_OUT_PATH, wording } from '@madav-hr-management-v1/shared';
import type { Page } from '@playwright/test';
import { watchEveryScreen } from './every-screen.ts';
import { codeFor, signInAs } from './people.ts';
import { expect, walk } from './walk.ts';

walk.use({ as: null });   // here one signs in as a person does

const words = wording.signIn;
const { account } = wording;
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The top of the page says who is signed in. */
const isIn = (page: Page, name: string) => expect(page.getByRole('link', { name: account.open(name) })).toBeVisible();
async function asksFor(page: Page, address: string) {
  await field(page, words.address).fill(address);
  await press(page, words.ask).click();
  await expect(title(page)).toHaveText(words.codeTitle);
}
async function types(page: Page, code: string) {
  await field(page, words.code).fill(code);
  await press(page, words.enter).click();
}
const wrongOne = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

walk('with the keyboard alone: the address, the code from the page of trial emails, and the app opens at the place that was wanted', async ({ page, everyScreen }) => {
  await page.goto('/people');
  await expect(title(page)).toHaveText(words.title);
  await expect(page).toHaveTitle(wording.tab(words.name));
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await everyScreen.holds();

  const tabTo = async (name: string) => {
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((words_) => { const e = document.activeElement as HTMLInputElement | null; return e?.textContent === words_ || e?.labels?.[0]?.firstChild?.textContent === words_; }, name)) return;
    }
    throw new Error(`The Tab key never came to "${name}".`);
  };
  await tabTo(words.address);
  await page.keyboard.type('amina');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText(words.noAddress);
  await everyScreen.holds();
  await field(page, words.address).focus();
  await page.keyboard.type('@example.com');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(words.codeTitle);
  await expect(page.getByText(words.sent('amina@example.com'))).toBeVisible();
  // One types at once. A phone offers the code that has just come, and shows the keys with digits.
  await expect(field(page, words.code)).toBeFocused();
  await expect(field(page, words.code)).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(field(page, words.code)).toHaveAttribute('inputmode', 'numeric');
  await everyScreen.holds();

  await tabTo(words.trialEmails);
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(wording.trialEmails.title);
  const code = (await page.frameLocator('iframe').getByText(/^\d{6}$/).textContent())?.trim() ?? '';
  await everyScreen.holds();
  await page.goBack();
  await expect(field(page, words.code)).toBeVisible();

  // It was copied with what stands around it.
  await field(page, words.code).focus();
  await page.evaluate((text) => { document.execCommand('insertText', false, text); }, ` ${code.slice(0, 3)} ${code.slice(3)}\u00a0`);
  await page.keyboard.press('Enter');
  await isIn(page, 'Amina Example');
  await expect(page).toHaveURL('/people');
  await expect(title(page)).toHaveText('People.');
  await expect(page.getByRole('navigation')).toHaveCount(await page.getByRole('button', { name: wording.menu.open }).isVisible() ? 0 : 1);
  await everyScreen.holds();

  await page.goto('/log');
  await expect(page.getByRole('listitem').filter({ hasText: wording.log.kind['signed-in'] }).filter({ hasText: 'Amina Example' })).toBeVisible();
});

walk('a code that was used opens nothing a second time, and the page says what to do', async ({ page, browser, app, everyScreen }) => {
  await page.goto('/');
  await asksFor(page, 'bo@example.com');
  const code = await codeFor(page.request, app.address, 'bo@example.com');
  // The same browser in a second window, opened before.
  const second = await browser.newContext({ baseURL: app.address, storageState: await page.context().storageState() });
  try {
    const other = await second.newPage();
    await other.goto('/');
    await expect(other.getByText(words.sentBefore)).toBeVisible();
    await types(page, code);
    await isIn(page, 'Bo Example');
    await types(other, code);
    await expect(other.getByRole('alert')).toContainText(words.over);
  } finally { await second.close(); }
  await everyScreen.holds();
});

walk('"Sign out everywhere" on one device: the other one is signed out too, by itself', async ({ page, browser, app, context, colorScheme, everyScreen }) => {
  await signInAs(context, app.address, 'bo@example.com');
  const other = await browser.newContext({ baseURL: app.address, colorScheme: colorScheme ?? 'light' });
  try {
    await signInAs(other, app.address, 'bo@example.com');
    const computer = await other.newPage();
    const holds = watchEveryScreen(other, computer, colorScheme === 'dark' ? 'dark' : 'light');
    await computer.goto('/people');
    await isIn(computer, 'Bo Example');
    await holds.holds();

    await page.goto('/');
    await page.getByRole('link', { name: account.open('Bo Example') }).click();
    await expect(title(page)).toHaveText(account.title);
    await expect(page).toHaveTitle(wording.tab(account.name));
    await expect(page.getByText(account.as('Bo Example', 'Paper Lantern Bakery'))).toBeVisible();
    await everyScreen.holds();
    await press(page, account.everywhere).click();
    await expect(title(page)).toHaveText(words.title);
    await expect(page).toHaveURL('/');
    // Nobody touches it.
    await expect(title(computer)).toHaveText(words.title, { timeout: 30_000 });
    await expect(computer.getByText('Bo Example')).toHaveCount(0);
    await holds.holds();
  } finally { await other.close(); }
});

walk('the press at the top signs out here, and another person signs in in the same browser', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'dita@example.com');
  await page.goto('/figures');
  await isIn(page, 'Dita Example');
  await page.getByRole('banner').getByRole('button', { name: account.out }).click();
  await expect(title(page)).toHaveText(words.title);
  await page.goBack();
  await expect(title(page)).toHaveText(words.title);
  await everyScreen.holds();
  await asksFor(page, 'chen@example.com');
  await types(page, await codeFor(page.request, app.address, 'chen@example.com'));
  await isIn(page, 'Chen Example');
  await expect(page.getByText('Dita')).toHaveCount(0);
});

walk('five wrong codes: the page says how long it waits, the person is told by email, and an address nobody knows gets the very same', async ({ page, everyScreen }) => {
  const through = async (address: string, wrong: string) => {
    const seen: (string | null)[] = [];
    await asksFor(page, address);
    for (let i = 0; i < 4; i += 1) {
      await types(page, wrong);
      await expect(page.getByRole('alert')).toContainText(words.wrong);
      await expect(field(page, words.code)).toHaveValue('');
      seen.push(await page.getByRole('main').textContent());
    }
    await everyScreen.holds();
    await types(page, wrong);
    await expect(page.getByRole('alert')).toContainText(words.waits('15', false));
    await everyScreen.holds();
    seen.push(await page.getByRole('main').textContent());
    await press(page, words.ask).click();
    await expect(page.getByRole('alert')).toContainText(words.waits('15', false));
    return seen.map((text) => text?.replaceAll(address, '…').replace(/in \d+ seconds?/, 'in … seconds'));
  };
  await page.goto('/');
  const strange = await through('never.was@example.com', '123456');
  await everyScreen.holds();
  await page.reload();
  await expect(title(page)).toHaveText(words.title);
  expect(await through('chen@example.com', '000000')).toEqual(strange);
  await everyScreen.holds();
  await page.goto('/trial-emails');
  await expect(page.getByText(wording.email.signInWaits.subject).first()).toBeVisible();
  await expect(page.getByText(/chen@example\.com/).first()).toBeVisible();
  await expect(page.getByText(/never\.was/)).toHaveCount(0);
  await everyScreen.holds();
});

walk('a new code can be asked for after a minute, and another address at once', async ({ page, everyScreen }) => {
  await page.clock.install();
  await page.goto('/');
  await asksFor(page, 'amina@example.com');
  await expect(press(page, words.again)).toHaveCount(0);
  await everyScreen.holds();
  await page.clock.fastForward(30_000);
  await expect(page.getByText(/in (30|29|28) seconds/)).toBeVisible();
  await everyScreen.holds();
  await page.clock.fastForward(31_000);
  await expect(press(page, words.again)).toBeVisible();
  await everyScreen.holds();
  // For the server the minute is not over: nothing is sent, and the page does not say that it was.
  await press(page, words.again).click();
  await expect(page.getByText(words.stillHolds)).toBeVisible();
  await expect(press(page, words.again)).toHaveCount(0);
  await everyScreen.holds();
  await press(page, words.other).click();
  await expect(field(page, words.address)).toHaveValue('amina@example.com');
  await asksFor(page, 'bo@example.com');
});

walk('somebody who works for two companies chooses one, sees that one alone, and goes over to the other', async ({ page, app, everyScreen }) => {
  await page.goto('/');
  await asksFor(page, 'Eli@Example.com ');
  await page.getByLabel(words.stay).selectOption(words.staysOwn);
  await types(page, wrongOne(await codeFor(page.request, app.address, 'eli@example.com')));
  await expect(page.getByRole('alert')).toContainText(words.wrong);
  await expect(page.getByLabel(words.stay), 'what was chosen stays').toHaveValue('own');
  await types(page, await codeFor(page.request, app.address, 'eli@example.com'));
  await expect(title(page)).toHaveText(words.choose);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await everyScreen.holds();
  await press(page, words.enterCompanyOf('Seven Kites Travel')).click();
  await isIn(page, 'Eli Example');
  await page.getByRole('link', { name: account.open('Eli Example') }).click();
  await expect(page.getByText(account.as('Eli Example', 'Seven Kites Travel'))).toBeVisible();
  await everyScreen.holds();
  await press(page, words.enterCompanyOf('Paper Lantern Bakery')).click();
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  await page.getByRole('link', { name: account.open('Eli Example') }).click();
  await expect(page.getByText(account.as('Eli Example', 'Paper Lantern Bakery'))).toBeVisible();
  const own = (await page.context().cookies()).find(({ name }) => name.endsWith('madav-session'));
  expect(own?.httpOnly && own.sameSite === 'Lax' && own.expires > Date.now() / 1000 + 29 * 86_400).toBe(true);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});

walk('somebody has left: the page they have open turns into the sign-in, and no code comes', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'bo@example.com');
  await page.goto('/people');
  await isIn(page, 'Bo Example');
  await everyScreen.holds();
  await app.type('left bo@example.com', /has left now/);
  await expect(title(page)).toHaveText(words.title, { timeout: 30_000 });
  await asksFor(page, 'bo@example.com');
  await expect(page.getByText(words.sent('bo@example.com'))).toBeVisible();
  await page.getByRole('link', { name: words.trialEmails }).click();
  await expect(page.getByText(/bo@example\.com/)).toHaveCount(2);   // the one email from before, as it is shown and in the list
});

walk('the records are away: signing in and out says so with a number, whoever is signed in stays, and it goes on when they are back', async ({ page, app, context, everyScreen }) => {
  await page.goto('/');
  await expect(title(page)).toHaveText(words.title);
  await everyScreen.holds();
  await app.type('away', /records are away/);
  await everyScreen.expecting({ path: SIGN_IN_CODE_PATH, status: 503 }, async () => {
    await field(page, words.address).fill('amina@example.com');
    await press(page, words.ask).click();
    await expect(page.getByRole('alert')).toContainText(words.notDone);
    await expect(page.getByRole('alert')).toContainText(/tell us this number: \d{6}\./);
    await everyScreen.holds();
  });
  await app.type('back', /records are back/);
  await asksFor(page, 'amina@example.com');
  const code = await codeFor(context.request, app.address, 'amina@example.com');
  await app.type('away', /records are away/);
  await everyScreen.expecting({ path: SIGN_IN_PATH, status: 503 }, async () => {
    await types(page, code);
    await expect(page.getByRole('alert')).toContainText(words.notDone);
    await everyScreen.holds();
  });
  await app.type('back', /records are back/);
  await types(page, code);
  await isIn(page, 'Amina Example');
  // What somebody changes on a page is surely not done then, and the page says that, as it did before there was a sign-in.
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  await everyScreen.holds();
  await page.goto('/log');
  await page.getByLabel(wording.log.keepFor).selectOption('5 years');
  await everyScreen.holds();
  await app.type('away', /records are away/);
  await everyScreen.expecting({ path: LOG_KEEP_PATH, status: 503 }, async () => {
    await press(page, wording.log.keepChange).click();
    await expect(page.getByText(wording.log.notDone)).toBeVisible();
    await expect(page.getByText(wording.log.inDoubt)).toHaveCount(0);
    await everyScreen.holds();
  });
  await everyScreen.expecting({ path: SIGN_OUT_PATH, status: 503 }, async () => {
    await page.getByRole('banner').getByRole('button', { name: account.out }).click();
    await expect(page.getByRole('alert')).toContainText(words.notDone);
    await isIn(page, 'Amina Example');
    await everyScreen.holds();
  });
  await app.type('back', /records are back/);
});

walk('who is not signed in sees the sign-in at every address the app has, also at that of a company that never was, and what is not there is not there for anybody', async ({ page, everyScreen }) => {
  for (const address of ['/', '/figures', '/account', '/log', '/watch', '/companies/00000000-0000-4000-8000-000000000000']) {
    await page.goto(address);
    await expect(title(page)).toHaveText(words.title);
    await expect(page).toHaveTitle(wording.tab(words.name));
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await everyScreen.holds();
  }
  await page.goto('/nowhere/at/all');
  await expect(title(page)).toHaveText(wording.notThere.title);
  await expect(page).toHaveTitle(wording.tab(wording.notThere.name));
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await everyScreen.holds();
  await page.getByRole('link', { name: wording.notThere.back }).click();
  await expect(title(page)).toHaveText(words.title);
});

walk('in a second window somebody goes over to another company: the first one says so by itself, and shows that company too', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'eli@example.com');
  await page.goto('/');
  await press(page, words.enterCompanyOf('Paper Lantern Bakery')).click();
  await isIn(page, 'Eli Example');
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  await everyScreen.holds();
  await page.goto('/account');
  await expect(page.getByText(account.as('Eli Example', 'Paper Lantern Bakery'))).toBeVisible();
  const second = await context.newPage();
  await second.goto('/account');
  await press(second, words.enterCompanyOf('Seven Kites Travel')).click();
  await isIn(second, 'Eli Example');
  await expect(second.getByRole('alert'), 'whoever chose it knows').toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText(account.movedTo('Seven Kites Travel'));
  await expect(page.getByRole('alert')).not.toContainText(account.undone);
  await expect(page.getByText(account.as('Eli Example', 'Seven Kites Travel'))).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('alert').getByRole('button', { name: wording.fault.close }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // The second window stays open. It asks every ten seconds who is signed in, and a question of a window that was closed never ends for the walk.
  await everyScreen.holds();
});

walk('something is pressed on a page that shows another company than the sign-in is in: it is not done, the page says so, and it begins anew with the other one', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'amina@example.com');
  const shown = page.waitForRequest((request) => request.url().endsWith(LOG_PATH));
  await page.goto('/log');
  const bakery = (await shown).headers()[COMPANY_HEADER];
  expect(bakery, 'every question says which company the page shows').toMatch(/^[0-9a-f-]{36}$/);
  await page.getByLabel(wording.log.keepFor).selectOption('5 years');
  await everyScreen.holds();
  const { who } = await (await page.request.get(SIGN_IN_PATH)).json() as { who: string };
  // Nobody made up may change something in two companies. So the sign-in is said to be in the other one from here on, as the server says it.
  const travel = { id: '00000000-0000-4000-8000-00000000000b', name: 'Seven Kites Travel' };
  await page.route(`**${SIGN_IN_PATH}`, (route) => route.fulfill({ json: { state: 'signed-in', who, person: travel.id, name: 'Amina Example', company: travel, companies: [travel] } }));
  await page.route(`**${LOG_KEEP_PATH}`, (route) => (route.request().headers()[COMPANY_HEADER] === bakery ? route.fulfill({ status: 409, json: { state: 'other-company' } }) : route.abort()));
  await page.route((url) => url.pathname === LOG_PATH, (route) => route.fulfill({ json: { state: 'log', lines: [], more: false, keep: { months: 6 } } }));
  await everyScreen.expecting({ path: LOG_KEEP_PATH, status: 409 }, async () => {
    await press(page, wording.log.keepChange).click();
    await expect(page.getByRole('alert')).toContainText(account.movedTo('Seven Kites Travel'));
    await expect(page.getByRole('alert')).toContainText(account.undone);
  });
  await expect(page.getByLabel(wording.log.keepFor), 'what was chosen for the first company is gone').toHaveValue('6');
  await everyScreen.holds();
});

walk('somebody else signs in in a second window: the first one says who is signed in now, and shows what is theirs', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'amina@example.com');
  await page.goto('/account');
  await expect(page.getByText(account.as('Amina Example', 'Paper Lantern Bakery'))).toBeVisible();
  await everyScreen.holds();
  // In the same company, and then in the other one.
  for (const [address, name, company] of [['bo@example.com', 'Bo Example', 'Paper Lantern Bakery'], ['chen@example.com', 'Chen Example', 'Seven Kites Travel']] as const) {
    await signInAs(context, app.address, address);
    await expect(page.getByRole('alert')).toContainText(account.somebodyElse(name, company));
    await expect(page.getByText(/went over/)).toHaveCount(0);
    await expect(page.getByText(account.as(name, company))).toBeVisible();
    await everyScreen.holds();
  }
});

walk('somebody else signed in in a second window, and something is pressed in the first one: nothing is done in their name, and the page says who is signed in now', async ({ page, app, context, everyScreen }) => {
  await signInAs(context, app.address, 'bo@example.com');
  await page.goto('/account');
  await expect(page.getByText(account.as('Bo Example', 'Paper Lantern Bakery'))).toBeVisible();
  await everyScreen.holds();
  await signInAs(context, app.address, 'amina@example.com');
  // The page has not heard of it yet. It was made for Bo, and would sign Amina out everywhere.
  await everyScreen.expecting({ path: SIGN_OUT_PATH, status: 409 }, async () => {
    await press(page, account.everywhere).click();
    await expect(page.getByRole('alert')).toContainText(account.somebodyElse('Amina Example', 'Paper Lantern Bakery'));
    await expect(page.getByRole('alert')).toContainText(account.undoneHere);
  });
  await isIn(page, 'Amina Example');
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  await everyScreen.holds();
  // She is still in, and the log has no line that she went.
  await page.goto('/log');
  await expect(page.getByRole('listitem').filter({ hasText: 'Amina Example' }).filter({ hasText: wording.log.kind['signed-in'] })).toHaveCount(1);
  await expect(page.getByRole('listitem').filter({ hasText: wording.log.kind['signed-out-everywhere'] })).toHaveCount(0);
});
