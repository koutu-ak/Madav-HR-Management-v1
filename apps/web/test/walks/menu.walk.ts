import { wording } from '@madav-hr-management-v1/shared';
import type { Locator, Page } from '@playwright/test';
import { withoutScreen } from './places.ts';
import { expect, walk } from './walk.ts';

const PLACES = [
  ['Home', '/'], ['Hiring', '/hiring'], ['Joining', '/joining'], ['People', '/people'],
  ['Figures', '/figures'], ['Bring in staff', '/bring-in-staff'], ['Fields', '/fields'],
] as const;

const menu = (page: Page) => page.getByRole('navigation', { name: wording.menu.menu });
const press = (page: Page) => page.getByRole('button', { name: wording.menu.open });
/** The value of the theme, as the browser draws it. */
const theme = (page: Page, name: string) => page.evaluate((value) => {
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = `var(--${value})`;
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}, name);
const wordmark = async (page: Page) => (await menu(page).getByRole('img', { name: wording.menu.madav }).boundingBox())?.height;
const title = (page: Page) => page.getByRole('heading', { level: 1 });

/** The page of this place is there. What it shows is its own walk's to check. */
async function isAt(page: Page, name: string) {
  await expect(page).toHaveTitle(name === 'Home' ? wording.appName : wording.tab(name));
  await expect(title(page)).toBeVisible();
}

walk('every place of the menu opens at an address of its own, and back, forward and reload work', async ({ page, isMobile, everyScreen }) => {
  const later = await withoutScreen();
  await page.goto('/');
  await expect(title(page)).toHaveText('Welcome to Madav HR.');
  const loaded = await page.evaluate(() => performance.timeOrigin);
  if (isMobile) await press(page).click();
  await expect(menu(page).getByRole('link')).toHaveText(PLACES.map(([name]) => name));
  if (isMobile) await page.keyboard.press('Escape');

  for (const [name, path] of PLACES.slice(1)) {
    if (isMobile) await press(page).click();
    await menu(page).getByRole('link', { name }).click();
    await expect(page).toHaveURL(path);
    await isAt(page, name);
    if (later.includes(path)) {
      await expect(title(page)).toHaveText(`${name}.`);
      await expect(page.getByText(wording.builtLater.line)).toBeVisible();
    }
    await expect(page.locator('nav [aria-current]')).toHaveText(name);
    await everyScreen.holds();
  }
  await page.goBack();
  await isAt(page, 'Bring in staff');
  await page.goBack();
  await isAt(page, 'Figures');
  await page.goForward();
  await isAt(page, 'Bring in staff');
  await expect(page).toHaveURL('/bring-in-staff');
  expect(await page.evaluate(() => performance.timeOrigin), 'the app was never loaded anew').toBe(loaded);

  await page.reload();
  await isAt(page, 'Bring in staff');
  await page.goto('/people/');
  await isAt(page, 'People');
});

walk('a link of the menu opens in a new tab when a person asks for that', async ({ page, context, isMobile }) => {
  await page.goto('/');
  if (isMobile) await press(page).click();
  const opened = context.waitForEvent('page');
  await menu(page).getByRole('link', { name: 'People' }).click({ modifiers: ['ControlOrMeta'] });
  const tab = await opened;
  await isAt(tab, 'People');
  await expect(page).toHaveURL('/');
});

/** The thing with the focus can be seen: it is on the screen, nothing lies over it, and the theme's ring is round it. */
async function focusIsSeen(page: Page) {
  const seen = await page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return 'nothing has the focus';
    const { outlineStyle, outlineWidth, outlineColor, outlineOffset, visibility } = getComputedStyle(e);
    if (outlineStyle !== 'solid' || Number.parseFloat(outlineWidth) < 2 || outlineColor !== 'rgb(6, 174, 254)') return `no ring: ${outlineWidth} ${outlineStyle} ${outlineColor}`;
    const { x, y, width, height } = e.getBoundingClientRect();
    const ring = Number.parseFloat(outlineOffset) + Number.parseFloat(outlineWidth);
    if (x < ring || y < ring || x + width + ring > innerWidth || y + height + ring > innerHeight) return 'its ring is cut off by the window';
    const there = document.elementFromPoint(x + width / 2, y + height / 2);
    return visibility === 'visible' && there && e.contains(there) ? 'seen' : 'it is hidden';
  });
  expect(seen).toBe('seen');
}

async function tabTo(page: Page, goal: Locator) {
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    await focusIsSeen(page);
    if (await goal.evaluate((e) => e === document.activeElement)) return;
  }
  throw new Error(`The Tab key never came to ${goal}.`);
}

walk('with the keyboard alone, every place can be reached and seen', async ({ page, isMobile, everyScreen }) => {
  await page.goto('/figures');
  for (const [name, path] of PLACES) {
    await expect(title(page)).toBeVisible();
    const link = menu(page).getByRole('link', { name });
    if (isMobile) {
      // The menu is closed: none of its places is in the way of the Tab key.
      await tabTo(page, press(page));
      await page.keyboard.press('Enter');
      await expect(page.locator('nav [aria-current]')).toBeFocused();
      await focusIsSeen(page);
      // Up from the page you are on, down to the last one: each place is come by.
      while (!await menu(page).getByRole('link').first().evaluate((e) => e === document.activeElement)) {
        await page.keyboard.press('Shift+Tab');
        await focusIsSeen(page);
      }
      if (name !== 'Home') await tabTo(page, link);
    } else await tabTo(page, link);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('main')).toBeFocused();
    await everyScreen.holds();
    await page.reload();
  }
  await expect(title(page)).toBeVisible();   // the page is there again before the first key
  await tabTo(page, page.getByRole('button', { name: new RegExp(`${wording.face.toLight}|${wording.face.toDark}`) }));
});

walk('on a phone the menu opens and closes, and on a computer it always stands there', async ({ page, isMobile, everyScreen }) => {
  await page.goto('/people');
  await isAt(page, 'People');
  if (!isMobile) {
    await expect(menu(page)).toBeVisible();
    await expect(press(page)).toBeHidden();
    expect(await wordmark(page)).toBe(16);
    // A window made narrow folds it away, and a wide one brings it back, also when it was open.
    await page.setViewportSize({ width: 500, height: 720 });
    await expect(menu(page)).toBeHidden();
    await everyScreen.holds();
    await press(page).click();
    await expect(menu(page)).toBeVisible();
    await everyScreen.holds();
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole('button', { name: /mode/ }).click({ trial: true, timeout: 5000 });   // the page is not held back any more
    await menu(page).getByRole('link', { name: 'Fields' }).click();
    await isAt(page, 'Fields');
    return;
  }
  const isOpen = async () => {
    await expect(menu(page)).toBeInViewport({ ratio: 1 });
    await everyScreen.holds();
  };
  const isClosed = async () => {
    await expect(menu(page)).toBeHidden();
    await expect(press(page)).toBeFocused();
    await everyScreen.holds();
  };
  await expect(menu(page)).toBeHidden();
  await press(page).tap();
  await isOpen();
  expect(await wordmark(page), "half again as tall as on a computer").toBe(24);
  await expect(menu(page), 'what floats has the edge of what floats').toHaveCSS('border-inline-end-color', await theme(page, 'float-line'));
  await menu(page).getByRole('button', { name: wording.menu.close }).tap();
  await isClosed();
  await press(page).tap();
  await isOpen();
  await page.touchscreen.tap(345, 600);   // beside the menu
  await isClosed();
  await press(page).tap();
  await page.keyboard.press('Escape');
  await isClosed();
  await press(page).tap();
  await menu(page).getByRole('link', { name: 'People' }).tap();   // the page it is on already
  await isClosed();
  await isAt(page, 'People');
});

walk('a very long name in the menu is cut short, and shows whole under the pointer', async ({ page, isMobile, everyScreen }) => {
  const long = 'Bring in staff of the Donaudampfschifffahrtsgesellschaftskapitänsvereinigung and all its daughters';
  await page.route('**/assets/*.js', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replaceAll('Bring in staff', long) });
  });
  await page.goto('/bring-in-staff');
  await isAt(page, long);
  await everyScreen.holds();
  if (isMobile) await press(page).click();
  const link = menu(page).getByRole('link', { name: long });
  const [row, other, all] = await Promise.all([link, menu(page).getByRole('link', { name: 'Fields' }), menu(page)].map((one) => one.boundingBox()));
  expect(row?.height, 'one line, as the others').toBe(other?.height);
  expect((row?.x ?? 0) + (row?.width ?? 0)).toBeLessThan((all?.x ?? 0) + (all?.width ?? 0));
  expect(await link.locator('.li-name').evaluate((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow)).toBe('ellipsis');
  await link.hover();
  await expect(link).toHaveAttribute('title', long);
  await menu(page).getByRole('link', { name: 'Fields' }).hover();
  await expect(menu(page).getByRole('link', { name: 'Fields' })).toHaveAttribute('title', '');
});

walk('for a language written from right to left the whole frame is mirrored', async ({ page, isMobile, everyScreen }) => {
  await page.route('**/people', async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace('dir="ltr"', 'dir="rtl"') });
  });
  await page.goto('/people');
  await isAt(page, 'People');
  const width = page.viewportSize()?.width ?? 0;
  const face = await page.getByRole('button', { name: /mode/ }).boundingBox();
  expect(face?.x).toBeLessThan(width / 4);
  if (isMobile) await press(page).click();
  const box = await menu(page).boundingBox();
  expect(width - (box?.x ?? 0) - (box?.width ?? 0)).toBeLessThan(20);
  await everyScreen.holds();
});
