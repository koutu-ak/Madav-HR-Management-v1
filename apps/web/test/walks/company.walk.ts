import { COMPANIES_PATH, wording } from '@madav-hr-management-v1/shared';
import { expect, walk } from './walk.ts';

walk('somebody of one company opens its page, and the address of another company does not exist for them', async ({ page, app, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });
  const at = (name: string) => new URL(new RegExp(`${name}: (\\S+)`).exec(app.said())?.[1] ?? '').pathname;
  const [bakery, travel] = [at('Paper Lantern Bakery'), at('Seven Kites Travel')];
  const doesNotExist = (address: string) => everyScreen.expecting({ path: address.replace('/companies', COMPANIES_PATH), status: 404 }, async () => {
    await page.goto(address);
    await expect(title).toHaveText('This page does not exist.');
    await expect(page).toHaveTitle(wording.tab(wording.notThere.name));
    await expect(page.getByText(/Bakery|Kites/)).toHaveCount(0);
    await everyScreen.holds();
  });

  // Nobody is signed in: no page of a company is there.
  await doesNotExist(bakery);
  await doesNotExist(travel);

  await app.type('company Paper Lantern Bakery', /You are somebody of Paper Lantern Bakery now/);
  await page.goto(bakery);
  await expect(title).toHaveText('Paper Lantern Bakery');
  await expect(page.getByText(wording.company.line)).toBeVisible();
  await expect(page).toHaveTitle(wording.tab('Paper Lantern Bakery'));
  await everyScreen.holds();
  await doesNotExist(travel);

  // They work for the other one too: they choose it, and see that one alone.
  await app.type('company seven kites travel', /You are somebody of Seven Kites Travel now/);
  await page.goto(travel);
  await expect(title).toHaveText('Seven Kites Travel');
  await everyScreen.holds();
  await doesNotExist(bakery);

  await app.type('company Nobody & Sons', /There is no company "Nobody & Sons" here/);
  await app.type('company', /Nobody is signed in now/);
  await doesNotExist(travel);
});

walk('the records go away on the page of a company: it is said, and the page comes back by itself', async ({ page, app, everyScreen }) => {
  const title = page.getByRole('heading', { level: 1 });
  const address = new URL(/Seven Kites Travel: (\S+)/.exec(app.said())?.[1] ?? '').pathname;
  await app.type('company Seven Kites Travel', /You are somebody of Seven Kites Travel now/);
  await everyScreen.expecting({ path: address.replace('/companies', COMPANIES_PATH), status: 503 }, async () => {
    await app.type('away', /records are away/);
    await page.goto(address);
    await expect(title).toHaveText(wording.away.title);
    await everyScreen.holds();
    await app.type('back', /records are back/);
    await expect(title).toHaveText('Seven Kites Travel');
  });
  await everyScreen.holds();
});
