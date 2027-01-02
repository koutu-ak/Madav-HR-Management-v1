import { BELONGING_ADDRESS, COMPANY_HEADER, COUNTRIES_PATH, LOG_ADDRESS, PART_ADDRESSES, PART_PATHS, PARTS_PATH, PERSON_HEADER, SETTINGS_ADDRESS, SIGN_IN_PATH, wording, type CompanyPart } from '@madav-hr-management-v1/shared';
import type { Page } from '@playwright/test';
import type { App } from './app.ts';
import { expect, walk } from './walk.ts';

const words = wording.parts;
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
const change = (page: Page, name: string) => page.getByRole('link', { name: words.changeOf(name), exact: true });
async function adds(page: Page, part: CompanyPart, name: string, above?: string): Promise<void> {
  if (above !== undefined) await page.getByRole('combobox', { name: words.above }).selectOption({ label: above });
  await page.getByLabel(words.newName[part]).fill(name);
  await page.keyboard.press('Enter');
}

walk('places and teams: added, put under each other, renamed, closed and opened again, and the log says it', async ({ page, everyScreen }) => {
  await page.goto('/');
  // The made-up company has some already, so the thing is brought back to the list first.
  await page.getByRole('button', { name: wording.next.backOf(wording.next.thing.places) }).click();
  await page.getByRole('link', { name: wording.next.openOf(wording.next.thing.places) }).click();
  await expect(title(page)).toHaveText(words.title.place);
  await everyScreen.holds();
  await page.getByRole('button', { name: words.add.place }).click();
  await expect(page.getByRole('alert')).toHaveText(words.wrongName);
  await adds(page, 'place', 'Corner shop');
  await expect(page.getByRole('status')).toHaveText(words.done.added('Corner shop'));
  await expect(row(page, 'Corner shop')).toContainText('United Kingdom');
  // Another country, which has several time zones.
  await page.getByRole('button', { name: words.otherCountry }).click();
  await page.getByLabel(wording.setUp.field.search).fill('portug');
  await page.keyboard.press('Enter');
  await page.getByLabel(wording.setUp.field.zone).selectOption('Atlantic/Madeira');
  await everyScreen.holds();
  await page.getByRole('button', { name: words.useCountry }).click();
  await adds(page, 'place', 'Funchal desk');
  await expect(row(page, 'Funchal desk')).toContainText('Portugal');
  // The same name, written another way.
  await adds(page, 'place', 'CORNER  Shop');
  await expect(page.getByRole('alert')).toContainText(words.same('Corner shop'));
  await everyScreen.holds();
  await page.getByRole('button', { name: words.notMeant, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: words.add.place }).click();
  await page.getByRole('button', { name: words.meant }).click();
  await expect(row(page, 'CORNER Shop')).toBeVisible();

  await change(page, 'Funchal desk').click();
  await expect(title(page)).toHaveText('Funchal desk');
  await expect(page.getByText(/Madeira/)).toBeVisible();
  await page.getByRole('button', { name: words.close.place }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.closed);
  await expect(page.getByRole('button', { name: words.open })).toBeVisible();
  await everyScreen.holds();
  await page.getByRole('link', { name: words.back.place }).click();
  await expect(page.locator('section', { has: page.getByRole('heading', { name: words.closedOnes }) })).toContainText('Funchal desk');

  await page.getByRole('link', { name: words.name.team, exact: true }).click();
  await expect(title(page)).toHaveText(words.title.team);
  await adds(page, 'team', 'Sales');
  await expect(row(page, 'Sales')).toBeVisible();
  await adds(page, 'team', 'North', 'Sales');
  await expect(row(page, 'North')).toContainText(words.under('Sales'));
  await adds(page, 'team', 'Harbour', 'North, under Sales');
  await expect(row(page, 'Harbour')).toContainText(words.under('North, under Sales'));
  await everyScreen.holds();
  // Under itself, in a circle over three.
  await change(page, 'Sales').click();
  await page.getByRole('combobox', { name: words.above }).selectOption({ label: 'Harbour, under North, under Sales' });
  await page.getByRole('button', { name: words.saveAbove }).click();
  await expect(page.getByRole('alert')).toContainText(words.circle);
  await everyScreen.holds();
  await page.getByRole('textbox', { name: words.rename }).fill('Selling');
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Selling');
  // It closes only when it is said where the team under it goes.
  await page.getByRole('button', { name: words.close.team }).click();
  await expect(page.getByRole('alert')).toHaveText(words.choose);
  await page.getByLabel(words.teamsTo).selectOption({ label: 'Shop' });
  await page.getByRole('button', { name: words.close.team }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.closed);
  await page.getByRole('link', { name: words.back.team }).click();
  await expect(row(page, 'Harbour')).toContainText(words.under('North, under Shop'));
  await expect(page.getByRole('combobox', { name: words.above }).getByRole('option', { name: 'Selling' })).toHaveCount(0);
  await change(page, 'Selling').click();
  await page.getByRole('button', { name: words.open }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.opened);

  await everyScreen.holds();
  await page.goto(LOG_ADDRESS);
  for (const kind of ['part-added', 'part-renamed', 'part-closed', 'part-opened', 'team-moved'] as const) await expect(page.getByRole('listitem').filter({ hasText: wording.log.kind[kind] }).first()).toBeVisible();
  const { part, partIs, partNamed, partThen, partBefore, partNone, teamMoved } = wording.log;
  await expect(page.getByText(partIs(part.place, partNamed('Funchal desk'))).first()).toBeVisible();
  await expect(page.getByText(partIs(part.team, partBefore(partNamed('Selling'), 'Sales')))).toBeVisible();
  await expect(page.getByText(partIs(part.team, partThen('Selling', 'Sales')))).toBeVisible();
  await expect(page.getByText(teamMoved(partNamed('North'), partNamed('Selling'), partNamed('Shop')))).toBeVisible();
  await expect(page.getByText(partNone, { exact: true })).toHaveCount(0);
  await everyScreen.holds();
});

walk('a second legal company: until then nobody sees the question, and from then on each person has one of the two', async ({ page, everyScreen }) => {
  await page.goto(`${BELONGING_ADDRESS}`);
  await expect(title(page)).toHaveText(words.who.title);
  await expect(row(page, 'Amina Example')).toContainText('Old mill, Night baking');
  await expect(row(page, 'Bo Example')).toContainText(words.who.nowhere);
  await everyScreen.holds();
  await change(page, 'Bo Example').click();
  await expect(title(page)).toHaveText('Bo Example');
  await expect(page.getByLabel(words.who.legalCompany)).toHaveCount(0);
  await page.getByLabel(words.who.place).selectOption({ label: 'Harbour shop' });
  await page.getByRole('button', { name: words.save }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.changed);

  await everyScreen.holds();
  await page.goto(SETTINGS_ADDRESS);
  await page.getByRole('link', { name: words.name['legal-company'] }).click();
  await change(page, 'Paper Lantern Bakery').click();
  await expect(page.getByText(words.onlyOne)).toBeVisible();
  await everyScreen.holds();
  await page.goBack();
  await adds(page, 'legal-company', 'Paper Lantern Oceania');
  await expect(row(page, 'Paper Lantern Bakery')).toContainText(words.people('3', false));
  await everyScreen.holds();
  await page.getByRole('link', { name: words.who.name }).click();
  await expect(row(page, 'Bo Example')).toContainText('Paper Lantern Bakery, Harbour shop');
  await change(page, 'Bo Example').click();
  await page.getByLabel(words.who.legalCompany).selectOption({ label: 'Paper Lantern Oceania' });
  await page.getByRole('button', { name: words.save }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.changed);
  await everyScreen.holds();

  // On the page of the settings the main one cannot quietly get the name of the other one either.
  await page.goto(SETTINGS_ADDRESS);
  const name = page.getByLabel(wording.settings.setting.name, { exact: true });
  await name.fill('Paper lantern OCEANIA');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText(words.same('Paper Lantern Oceania'));
  await everyScreen.holds();
  await page.getByRole('button', { name: words.notMeant, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // The main one closes. Its people go to the other one, which the whole company is named after from then on.
  await page.goto(PART_ADDRESSES['legal-company']);
  await change(page, 'Paper Lantern Bakery').click();
  await expect(page.getByText(words.peopleGo('2', false))).toBeVisible();
  await everyScreen.holds();
  await page.getByLabel(words.peopleTo).selectOption({ label: 'Paper Lantern Oceania' });
  await page.getByRole('button', { name: words.close['legal-company'] }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.closed);
  await everyScreen.holds();
  await page.goto('/account');
  await expect(page.getByText(wording.account.as('Amina Example', 'Paper Lantern Oceania'))).toBeVisible();

  // A place that still has somebody asks where they go.
  await everyScreen.holds();
  await page.goto(PART_ADDRESSES.place);
  await change(page, 'Harbour shop').click();
  await expect(page.getByText(words.peopleGo('1', true))).toBeVisible();
  await page.getByLabel(words.peopleTo).selectOption({ label: 'Old mill' });
  await page.getByRole('button', { name: words.close.place }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.closed);
  await everyScreen.holds();
  await page.goto(BELONGING_ADDRESS);
  await expect(row(page, 'Bo Example')).toContainText('Old mill');
  await expect(row(page, 'Bo Example')).not.toContainText('Oceania');
  await everyScreen.holds();
});

walk('the answer to a press is lost on its way: the page asks what holds and says it, done or not', async ({ page, app, everyScreen }) => {
  await page.goto(PART_ADDRESSES.team);
  await expect(title(page)).toHaveText(words.title.team);
  const lost = async (reaches: (send: () => Promise<unknown>) => void | Promise<unknown>, pressed: () => Promise<void>) => {
    await everyScreen.holds();
    await page.route(`**${PART_PATHS.team}**`, async (route) => {
      const { [COMPANY_HEADER]: company = '', [PERSON_HEADER]: person = '' } = route.request().headers();
      const [url, method, data] = [route.request().url(), route.request().method(), route.request().postDataJSON() as unknown];
      await reaches(() => page.request.fetch(url, { method, data, headers: { origin: app.address, [COMPANY_HEADER]: company, [PERSON_HEADER]: person } }));
      await route.abort();
    }, { times: 1 });
    await pressed();
    await everyScreen.holds().catch((fault: Error) => expect(fault.message).toContain('A request failed'));
  };
  // The server does it, and the browser never hears of it.
  await lost((send) => send(), () => adds(page, 'team', 'Heard of late'));
  await expect(page.getByRole('status')).toHaveText(words.foundDone);
  await expect(row(page, 'Heard of late')).toHaveCount(1);
  await expect(page.getByLabel(words.newName.team)).toHaveValue('');
  // It never reached the server. Nobody says so before a later answer is the same, and what was typed is still there.
  await lost(() => undefined, () => adds(page, 'team', 'Never came'));
  await expect(page.getByText(words.inDoubt)).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(words.foundNotDone);
  await expect(row(page, 'Never came')).toHaveCount(0);
  await expect(page.getByLabel(words.newName.team)).toHaveValue('Never came');
  // The server is still at work when the page asks for the first time.
  await lost((send) => { setTimeout(() => { void send(); }, 1500); }, () => page.getByRole('button', { name: words.add.team }).click());
  await expect(page.getByText(words.inDoubt)).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(words.foundDone);
  await expect(row(page, 'Never came')).toHaveCount(1);
  // Closing it, on its own page.
  await change(page, 'Shop').click();
  await expect(title(page)).toHaveText('Shop');
  await lost((send) => send(), () => page.getByRole('button', { name: words.close.team }).click());
  await expect(page.getByRole('button', { name: words.open })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(words.foundDone);
});

walk('300 teams in six levels and 200 places, long names and other writings: the pages stay whole, and one is found by typing', async ({ page, app, everyScreen }) => {
  const who = await (await page.request.get(app.address + SIGN_IN_PATH)).json() as { company: { id: string }; person: string };
  const key = (number: number) => `50000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  const sends = async (part: CompanyPart, all: object[]) => { for (let at = 0; at < all.length; at += 10) await Promise.all(all.slice(at, at + 10).map(async (data) => expect((await (await page.request.post(app.address + PART_PATHS[part], { headers: { origin: app.address, [COMPANY_HEADER]: who.company.id, [PERSON_HEADER]: who.person }, data })).json() as { state: string }).state).toBe('changed'))); };
  const long = `${'Überlandvertriebsgesellschaft'.repeat(6)}`;
  const names = [long, 'فريق المبيعات', '営業部', 'ทีมขาย', '<b>"Sales" & \'Co\'</b>'];
  for (let level = 1; level <= 6; level += 1) await sends('team', Array.from({ length: 50 }, (_, i) => ({ id: key(level * 100 + i), name: level === 1 && names[i] ? names[i] : `Team ${level}.${i}`, above: level === 1 ? null : key((level - 1) * 100 + i) })));
  await sends('place', Array.from({ length: 200 }, (_, i) => ({ id: key(1000 + i), name: names[i] ?? `Place ${i}`, country: 'GB' })));

  const began = Date.now();
  await page.goto(PART_ADDRESSES.team);
  await expect(title(page)).toHaveText(words.title.team);
  expect(Date.now() - began).toBeLessThan(5000);
  await everyScreen.holds();
  const search = page.getByRole('searchbox', { name: words.search.team }).last();
  await search.fill('team6.49');
  await expect(row(page, 'Team 6.49')).toContainText(words.under('Team 5.49, under Team 4.49, under Team 3.49, under Team 2.49, under Team 1.49'));
  await search.fill('営業');
  await expect(page.getByRole('link', { name: new RegExp(`^${words.changeOf('')}`) })).toHaveCount(6);
  await everyScreen.holds();
  await search.fill('nobody has this');
  await expect(page.getByText(words.notFound)).toBeVisible();
  await search.fill('');
  await page.getByRole('button', { name: words.more('253') }).click();
  await expect(page.getByRole('button', { name: words.more('203') })).toBeVisible();

  await everyScreen.holds();
  await page.goto(PART_ADDRESSES.place);
  await page.getByRole('searchbox', { name: words.search.place }).fill('überland');
  await change(page, long).click();
  await expect(title(page)).toHaveText(long);
  await everyScreen.holds();
  // Somebody gets a team out of the 300, found by typing.
  await page.goto(BELONGING_ADDRESS);
  await change(page, 'Bo Example').click();
  await page.getByRole('searchbox', { name: words.search.team }).fill('TEAM 6.0');
  await page.getByRole('combobox', { name: words.who.team, exact: true }).selectOption({ label: [6, 5, 4, 3, 2].map((level) => `Team ${level}.0, under `).join('') + long });
  await page.getByRole('button', { name: words.save }).click();
  await expect(page.getByRole('status')).toHaveText(words.done.changed);
  await everyScreen.holds();
});

walk.describe('as somebody else of the company', () => {
  walk.use({ as: 'bo@example.com' });
  walk('whoever does not look after the company finds none of these pages', async ({ page, everyScreen }) => {
    await everyScreen.expecting({ path: PARTS_PATH, status: 404 }, async () => {
      await page.goto(PART_ADDRESSES.team);
      await expect(title(page)).toHaveText(wording.notThere.title);
      await everyScreen.holds();
    });
  });
});

walk('the list of the countries comes late, and not to every part of the page at once: nothing takes the focus from whoever is typing', async ({ page, everyScreen }) => {
  let asked = 0;
  await page.route(`**${COUNTRIES_PATH}`, async (route) => { asked += 1; await new Promise((go) => { setTimeout(go, asked === 1 ? 200 : 1200); }); await route.continue(); });
  // Whoever gets the focus after the name of the new place is written down.
  await page.addInitScript(() => { addEventListener('focusin', (event) => { const on = event.target; if (on instanceof HTMLInputElement) document.documentElement.dataset.focused = `${document.documentElement.dataset.focused ?? ''}${on.closest('label')?.textContent ?? ''};`; }); });
  await page.goto(PART_ADDRESSES.place);
  const name = page.getByLabel(words.newName.place);
  await expect(name).toBeVisible();
  await expect(row(page, 'United Kingdom')).toBeVisible();
  await name.fill('Late');
  await expect(name).toHaveValue('Late');
  expect(await page.evaluate(() => document.documentElement.dataset.focused)).toBe(`${words.newName.place};`);
  await everyScreen.holds();
});

walk('a key nobody has, and what is no key at all, lead to the page that says so', async ({ page, everyScreen }) => {
  for (const key of ['50000000-0000-4000-8000-000000000001', 'not-a-key']) {
    await page.goto(`${PART_ADDRESSES.team}/${key}`);
    await expect(title(page)).toHaveText(wording.notThere.title);
    await everyScreen.holds();
  }
});
