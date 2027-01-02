import type { Page, Request } from '@playwright/test';
import { FAULTS_PATH, GREETING_PATH, WATCH_PATH, wording } from '@madav-hr-management-v1/shared';
import { expect, walk } from './walk.ts';

const TYPED = 'Amina Example earns 84250';
const words = wording.watch;

/** The number the person sees now. */
async function numberOn(page: Page): Promise<string> {
  const said = await page.getByText(/tell us this number: \d{6}\.$/).last().textContent();
  return /\d{6}/.exec(said ?? '')?.[0] ?? 'none';
}
const part = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });

walk('the records are taken away: the person sees a number, and the page for us lists it and says what is away', async ({ page, app, everyScreen }) => {
  await page.goto('/watch');
  await expect(page).toHaveTitle(wording.tab(words.name));
  await expect(part(page, words.part.records)).toContainText(words.state.well);
  await expect(page.getByText(words.none)).toBeVisible();
  await everyScreen.holds();

  await app.type('away', /records are away/);
  // It is open already, and finds out by itself.
  await expect(part(page, words.part.records)).toContainText(words.state.away, { timeout: 30_000 });
  await expect(page.getByText(words.notWhole)).toBeVisible();
  await expect(part(page, words.part.rules)).toContainText(words.state.unknown);
  await everyScreen.holds();

  let number = '';
  await everyScreen.expecting({ path: GREETING_PATH, status: 503 }, async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.away.title);
    number = await numberOn(page);
    await everyScreen.holds();
    await page.goto('/watch');
    await expect(page.getByText(words.fault(number, words.kind['records-away']))).toBeVisible();
  });
  await everyScreen.holds();

  await app.type('back', /records are back/);
  await page.reload();
  await expect(page.getByText(words.faultsLine)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(words.fault(number, words.kind['records-away']))).toBeVisible();
  await expect(part(page, words.part.records)).toContainText(words.state.faults);
  await everyScreen.holds();
});

walk('a screen and a press break over what somebody typed: each says its number, and nothing of what was typed leaves the browser', async ({ page, app, everyScreen }) => {
  const sent: Request[] = [];
  page.on('request', (request) => { if (new URL(request.url()).pathname === FAULTS_PATH) sent.push(request); });
  await app.type(`greeting ${TYPED}`, /greeting is changed/);
  // No screen breaks by itself. This one does, because the browser fails it while it draws these words.
  await page.addInitScript((typed) => {
    const trim = String.prototype.trim;
    String.prototype.trim = function broken() {
      if (String(this) === typed) throw new Error(`broken by ${typed}`);
      return trim.call(this);
    };
  }, TYPED);
  await page.goto('/?name=Amina%20Example');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.broken.title);
  const screen = await numberOn(page);
  await expect(everyScreen.holds()).rejects.toThrow(/console has an error/);
  await everyScreen.holds();

  await page.goto('/people?name=Amina%20Example');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('People.');
  await page.evaluate((typed) => { setTimeout(() => { throw new Error(`broken by ${typed}`); }); }, TYPED);
  await expect(page.getByRole('alert')).toContainText(wording.fault.page);
  const press = await numberOn(page);
  await expect(everyScreen.holds()).rejects.toThrow(/threw an error/);
  await everyScreen.holds();
  await page.getByRole('button', { name: wording.fault.close, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.evaluate((typed) => { void Promise.reject(new Error(`broken by ${typed}`)); }, TYPED);
  await expect(page.getByRole('alert')).toContainText(press);
  await expect(everyScreen.holds()).rejects.toThrow(/threw an error/);
  await page.getByRole('button', { name: wording.fault.again }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // That loads the page anew. It is whole before the walk leaves it.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('People.');
  await everyScreen.holds();

  expect(new Set([screen, press]).size).toBe(2);
  await page.goto('/watch');
  await expect(page.getByText(words.fault(screen, words.kind['screen-broken']))).toBeVisible();
  await expect(page.getByText(words.fault(press, words.kind['page-broken']))).toBeVisible();
  await expect(part(page, words.part.screens)).toContainText(words.state.faults);
  await expect(part(page, words.part.records)).toContainText(words.state.well);
  expect(sent.length).toBeGreaterThan(1);
  for (const request of sent) expect(request.postData()).not.toMatch(/amina|84250/i);
  expect(await page.getByRole('main').textContent()).not.toMatch(/amina|84250/i);
});

walk('whatever is thrown is told, also nothing at all, and a remark of the browser is not', async ({ page, everyScreen }) => {
  await page.goto('/people');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('People.');
  // The browser says this when a page draws in more than one go. Nothing is broken then.
  await page.evaluate(() => { dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' })); });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await everyScreen.holds();
  for (const thrown of [null, '']) {
    await page.evaluate((what) => { setTimeout(() => { throw what; }); }, thrown);
    await expect(page.getByRole('alert')).toContainText(/tell us this number: \d{6}\./);
    await page.getByRole('button', { name: wording.fault.close, exact: true }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  const number = await page.evaluate(() => { setTimeout(() => { throw null; }); }).then(() => numberOn(page));
  await expect(everyScreen.holds()).rejects.toThrow(/threw an error/);
  await page.goto('/watch');
  await expect(page.getByText(words.fault(number, words.kind['page-broken']))).toBeVisible();
});

walk('without its setting the page for us is not there, and neither the page nor the tab tells of it', async ({ page, everyScreen }) => {
  await page.route(`**${WATCH_PATH}`, (route) => route.fulfill({ status: 404, json: { statusCode: 404 } }));
  await everyScreen.expecting({ path: WATCH_PATH, status: 404 }, async () => {
    await page.goto('/watch');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(wording.notThere.title);
    await expect(page).toHaveTitle(wording.tab(wording.notThere.name));
    await everyScreen.holds();
  });
  await page.getByRole('link', { name: wording.notThere.back }).click();
  await expect(page).toHaveTitle(wording.appName);
});
