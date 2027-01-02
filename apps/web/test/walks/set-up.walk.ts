import { INVITATION_PATH, invitationKeyOf, SET_UP_ADDRESS, SET_UP_PATH, SETTINGS_ADDRESS, TRIAL_ADDRESS, TRIAL_EMAILS_PATH, TRIAL_INVITATION_PATH, nextThings, wording, type TrialEmailsAnswer } from '@madav-hr-management-v1/shared';
import { type Browser, type Page } from '@playwright/test';
import { WHERE } from '../../src/next-where.ts';
import { startApp, type App } from './app.ts';
import { losesOne } from './lost.ts';
import { codeFor } from './people.ts';
import { expect, walk as anyWalk } from './walk.ts';

const words = wording.setUp;
const LOCK = { username: 'trying', password: 'for-trying-only' };
// Invitations are made in the trial version alone, so these walks go through that one.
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
walk.use({ as: null, httpCredentials: LOCK });

/** The link in the newest invitation to this address, as it stands in the email. */
async function linkFor(page: Page, app: App, address: string): Promise<string> {
  for (let turn = 0; turn < 100; turn += 1) {
    const answer = await (await page.request.get(app.address + TRIAL_EMAILS_PATH)).json() as TrialEmailsAnswer;
    const text = answer.state === 'emails' ? answer.emails.find(({ to, kind }) => to === address && kind === 'company-invited')?.content?.text : undefined;
    const link = /http\S+#\S+/.exec(text ?? '')?.[0];
    if (link && invitationKeyOf(link)) return link;
    await new Promise((next) => { setTimeout(next, 50); });
  }
  throw new Error(`No invitation came for ${address}.`);
}
const invited = async (page: Page, app: App, address: string) => {
  await page.request.post(app.address + TRIAL_INVITATION_PATH, { headers: { origin: app.address }, data: { address } });
  return linkFor(page, app, address);
};
/** Types the code and is in. */
async function typesCode(page: Page, app: App, address: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.signIn.codeTitle);
  await page.getByLabel(wording.signIn.code, { exact: true }).fill(await codeFor(page.request, app.address, address));
  await page.getByRole('button', { name: wording.signIn.enter, exact: true }).click();
}
const goesIn = async (page: Page, app: App, link: string, address: string) => {
  await page.goto(link);
  await page.getByRole('button', { name: words.ask }).click();
  await typesCode(page, app, address);
};
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const another = (browser: Browser, app: App) => browser.newContext({ httpCredentials: LOCK, baseURL: app.address }).then((context) => context.newPage());

walk('an invitation, three questions, and an empty app with what comes next. It takes under five minutes', async ({ page, app, everyScreen }) => {
  const began = Date.now();
  await page.goto(TRIAL_ADDRESS);
  const section = page.locator('section', { has: page.getByRole('heading', { name: wording.trial.invite }) });
  await section.getByLabel(wording.trial.inviteTo).fill('New.Founder@example.com');
  await section.getByRole('button', { name: wording.trial.inviteSend }).click();
  await expect(page.getByText(wording.trial.invited('new.founder@example.com'))).toBeVisible();
  await everyScreen.holds();

  await page.goto(await linkFor(page, app, 'new.founder@example.com'));
  await expect(title(page)).toHaveText(words.title);
  await expect(page.getByText(words.for('new.founder@example.com'))).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('button', { name: words.ask }).click();
  await typesCode(page, app, 'new.founder@example.com');

  await expect(title(page)).toHaveText(words.question.name);
  await everyScreen.holds();
  await page.getByRole('button', { name: words.next }).click();
  await expect(page.getByRole('alert')).toHaveText(words.wrongName);
  await page.getByLabel(words.field.name).fill('Blue Kettle Pottery');
  await page.keyboard.press('Enter');

  await expect(title(page)).toHaveText(words.question.country);
  await everyScreen.holds();
  await page.getByLabel(words.field.search).fill('xyz');
  await expect(page.getByText(words.notFound)).toBeVisible();
  await page.getByLabel(words.field.search).fill('united');
  await expect(page.getByRole('button', { name: words.chooseOf('United States') })).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('button', { name: words.chooseOf('United States') }).click();
  await expect(page.getByText(words.zoneLine('United States'))).toBeVisible();
  await everyScreen.holds();
  await page.getByLabel(words.field.zone).selectOption('America/Chicago');
  await page.getByRole('button', { name: words.next }).click();

  await expect(title(page)).toHaveText(words.question.size);
  // Back to the one before, where the answer still stands.
  await page.getByRole('button', { name: words.back }).click();
  await expect(page.getByText(words.chosen('United States'))).toBeVisible();
  await page.getByLabel(words.field.search).fill('deutsch');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(words.field.zone)).toBeVisible();
  await page.getByLabel(words.field.zone).selectOption('Europe/Berlin');
  await page.getByRole('button', { name: words.next }).click();
  await expect(title(page)).toHaveText(words.question.size);
  await everyScreen.holds();
  await page.getByLabel(words.field.size).selectOption('11-50');
  await page.getByRole('button', { name: words.done }).click();

  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  expect(Date.now() - began).toBeLessThan(5 * 60_000);
  await expect(page.getByRole('link', { name: wording.account.open('new.founder') })).toBeVisible();
  await expect(page.getByRole('heading', { name: wording.next.title })).toBeVisible();
  await everyScreen.holds();

  // What is not built yet says so, and cannot be pressed.
  for (const thing of nextThings.filter((one) => WHERE[one] === undefined)) await expect(page.getByText(`${wording.next.about[thing]} ${wording.next.later}`)).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(`^${wording.next.openOf('')}`) })).toHaveCount(Object.keys(WHERE).length);
  await page.getByRole('button', { name: wording.next.awayOf(wording.next.thing.teams) }).click();
  await expect(page.getByRole('button', { name: wording.next.backOf(wording.next.thing.teams) })).toBeVisible();
  await everyScreen.holds();
  await page.reload();
  await page.getByRole('button', { name: wording.next.backOf(wording.next.thing.teams) }).click();
  await expect(page.getByRole('button', { name: wording.next.awayOf(wording.next.thing.teams) })).toBeVisible();

  // They say who they are, and that goes from the list by itself.
  await page.getByRole('link', { name: wording.next.openOf(wording.next.thing['your-name']) }).click();
  await expect(title(page)).toHaveText(wording.settings.title);
  await expect(page.getByLabel(wording.settings.setting.zone)).toHaveValue('Europe/Berlin');
  await expect(page.getByLabel(wording.settings.setting.currency)).toHaveValue('EUR');
  await everyScreen.holds();
  await page.getByLabel(wording.settings.yourName, { exact: true }).fill('Nora Example');
  await page.getByRole('button', { name: wording.settings.saveOf(wording.settings.yourName) }).click();
  await expect(page.getByRole('link', { name: wording.account.open('Nora Example') })).toBeVisible();
  await page.goBack();
  await expect(page.getByText(wording.next.how.done)).toBeVisible();
  await everyScreen.holds();

  // The page for us says in the trial version through how many doors the questions come. Here there is none.
  await page.goto('/watch');
  await expect(page.getByRole('heading', { name: wording.watch.doors })).toBeVisible();
  await expect(page.getByText(wording.watch.doorsRight)).toBeVisible();
  await everyScreen.holds();
});

walk('without an invitation, and with one that is used or over, a friendly page says how to get one', async ({ page, app, everyScreen }) => {
  await page.goto('/');
  await page.getByRole('link', { name: words.name }).click();
  await expect(title(page)).toHaveText(words.noneTitle);
  await expect(page.getByText(words.howLine)).toBeVisible();
  await everyScreen.holds();
  await page.goto(`${SET_UP_ADDRESS}#${'x'.repeat(43)}`);
  await expect(title(page)).toHaveText(words.noneTitle);
  await everyScreen.holds();

  // The same email again: they are led to the company they have.
  const link = await invited(page, app, 'nora@example.com');
  await goesIn(page, app, link, 'nora@example.com');
  await page.getByLabel(words.field.name).fill('Blue Kettle Pottery');
  await page.keyboard.press('Enter');
  await page.getByLabel(words.field.search).fill('singapore');
  await page.keyboard.press('Enter');
  await page.getByLabel(words.field.size).selectOption('1-10');
  await page.getByRole('button', { name: words.done }).click();
  await expect(page.getByRole('heading', { name: wording.next.title })).toBeVisible();
  await everyScreen.holds();
  await page.goto(link);
  await expect(title(page)).toHaveText(words.usedTitle);
  await everyScreen.holds();
  await page.getByRole('link', { name: words.done }).click();
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  await expect(page.getByRole('heading', { name: wording.next.title })).toBeVisible();
  await everyScreen.holds();
  const next = await invited(page, app, 'nora@example.com');
  await page.goto(next);
  await expect(title(page)).toHaveText(words.haveOne);
  await everyScreen.holds();
  await page.getByRole('link', { name: words.done }).click();
  await expect(page.getByRole('link', { name: wording.account.open('nora') })).toBeVisible();
});

walk('somebody who closes the browser in the middle goes on at the same question, also on another device', async ({ page, browser, app, everyScreen }) => {
  const link = await invited(page, app, 'mid@example.com');
  await goesIn(page, app, link, 'mid@example.com');
  await page.getByLabel(words.field.name).fill('Half a Company');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(words.question.country);
  await everyScreen.holds();
  await page.reload();
  await expect(title(page)).toHaveText(words.question.country);
  await everyScreen.holds();
  // At every address of the app it is the question that stands there.
  await page.goto('/people');
  await expect(title(page)).toHaveText(words.question.country);
  await everyScreen.holds();

  // Without the link this time: the address and a code are enough.
  const phone = await another(browser, app);
  await phone.goto('/');
  await phone.getByLabel(wording.signIn.address).fill('mid@example.com');
  await phone.getByRole('button', { name: wording.signIn.ask }).click();
  await typesCode(phone, app, 'mid@example.com');
  await expect(title(phone)).toHaveText(words.question.country);
  await phone.getByRole('button', { name: words.back }).click();
  await expect(phone.getByLabel(words.field.name)).toHaveValue('Half a Company');
  await phone.context().close();
});

walk('somebody else is signed in where the link is pressed: they sign out first, and go on with the invitation', async ({ page, app, everyScreen }) => {
  const link = await invited(page, app, 'guest@example.com');
  await goesIn(page, app, await invited(page, app, 'host@example.com'), 'host@example.com');
  await expect(title(page)).toHaveText(words.question.name);
  await everyScreen.holds();
  await page.goto(link);
  await expect(page.getByText(words.somebodyElse('guest@example.com'))).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('button', { name: words.goOn }).click();
  await expect(page.getByText(words.for('guest@example.com'))).toBeVisible();
  await everyScreen.holds();
});

walk('by keyboard alone, with a name of 200 letters, and while the records are away nothing of it is lost', async ({ page, app, everyScreen }) => {
  const long = `${'Ümläut & Söhne <b>"\''.repeat(10)}`.slice(0, 199) + '漢';
  const press = async (name: string) => { for (let i = 0; i < 60; i += 1) { await page.keyboard.press('Tab'); if (await page.evaluate((wanted) => { const on = document.activeElement; return (on?.getAttribute('aria-label') ?? on?.textContent) === wanted; }, name)) { await page.keyboard.press('Enter'); return; } } throw new Error(`The Tab key never comes to "${name}".`); };
  await page.goto(await invited(page, app, 'keys@example.com'));
  await expect(title(page)).toHaveText(words.title);
  await press(words.ask);
  await expect(title(page)).toHaveText(wording.signIn.codeTitle);
  await page.keyboard.type(await codeFor(page.request, app.address, 'keys@example.com'));
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(words.question.name);
  await page.keyboard.type(long);
  await everyScreen.expecting({ path: SET_UP_PATH, status: 503 }, async () => {
    await app.type('away', /records are away/);
    await page.keyboard.press('Enter');
    await expect(page.getByText(words.notDone)).toBeVisible();
    await everyScreen.holds();
    await app.type('back', /records are back/);
    await page.keyboard.press('Enter');
    await expect(title(page)).toHaveText(words.question.country);
  });
  await expect(page.getByLabel(words.field.search)).toBeFocused();
  await page.keyboard.type('singap');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(words.question.size);
  await page.getByLabel(words.field.size).focus();
  await page.keyboard.type('51');
  await press(words.done);
  await expect(page.getByRole('heading', { name: wording.next.title })).toBeVisible();
  await everyScreen.holds();
  await page.goto(SETTINGS_ADDRESS);
  await expect(page.getByLabel(wording.settings.setting.name, { exact: true })).toHaveValue(long);
  await everyScreen.holds();
  await page.goto('/account');
  await everyScreen.holds();
});

walk('many from one place are slowed down, and told so', async ({ page, app, everyScreen }) => {
  const link = await invited(page, app, 'slow@example.com');
  for (let i = 0; i < 20; i += 1) await page.request.post(app.address + INVITATION_PATH, { headers: { origin: app.address }, data: { invitation: 'y'.repeat(43) } });
  await page.goto(link);
  await expect(page.getByText(/Many tries came from your place/)).toBeVisible();
  await everyScreen.holds();
  await page.goto('/');
  await expect(title(page)).toHaveText(wording.signIn.title);
  await everyScreen.holds();
});

walk('the answer to a question is lost on its way: the page asks what was kept, goes on from there, and after the last one it is in the company', async ({ page, app, everyScreen }) => {
  const address = 'lost@example.com';
  await goesIn(page, app, await invited(page, app, address), address);
  await expect(title(page)).toHaveText(words.question.name);
  /** The next answer gets lost: after the server has done it, or before it ever came there. */
  const loses = async (reaches: boolean) => page.route(`**${SET_UP_PATH}`, async (route) => {
    if (route.request().method() !== 'PUT') { await route.fallback(); return; }
    if (reaches) await route.fetch();
    await route.abort();
    await page.unroute(`**${SET_UP_PATH}`);
  });
  await everyScreen.holds();
  await loses(true);
  await page.getByLabel(words.field.name).fill('Lost and Found');
  await losesOne(page, everyScreen, () => page.keyboard.press('Enter'));
  await expect(title(page)).toHaveText(words.question.country);
  await everyScreen.holds();
  await page.getByLabel(words.field.search).fill('singap');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText(words.question.size);
  await everyScreen.holds();
  // It never came there: the page says so only after it has asked twice.
  await loses(false);
  await page.getByLabel(words.field.size).selectOption('1-10');
  await losesOne(page, everyScreen, () => page.getByRole('button', { name: words.done }).click());
  await expect(page.getByText(words.inDoubt)).toBeVisible();
  await expect(page.getByText(words.notDone)).toBeVisible();
  await everyScreen.holds();
  // The company was made, and the browser never heard of it.
  await loses(true);
  // That it asks once more as somebody without a company is refused by the server, and is a part of the same.
  await losesOne(page, everyScreen, async () => {
    await page.getByRole('button', { name: words.done }).click();
    await expect(title(page)).toHaveText('Welcome to Madav HR.');
  });
  await expect(page.getByText(words.notDone)).toHaveCount(0);
  await everyScreen.holds();
  await page.reload();
  await expect(page.getByRole('heading', { name: wording.next.title })).toBeVisible();
});
