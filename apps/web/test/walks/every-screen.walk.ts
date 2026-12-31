import { expect, walk } from './walk.ts';

// The guard is itself tried: each fault is put into a good page, and has to be found.
walk('a screen that does not hold what it must is found', async ({ page, everyScreen }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await everyScreen.holds();

  await walk.step('wider than the screen', async () => {
    const style = await page.addStyleTag({ content: '.page { width: calc(100vw + 1px); max-width: none; }' });
    await expect(everyScreen.holds()).rejects.toThrow(/wider than the screen: .*<main class="page">/);
    await style.evaluate((e) => (e as Element).remove());
    await everyScreen.holds();
  });

  await walk.step('an error is thrown', async () => {
    const heard = page.waitForEvent('pageerror');
    await page.evaluate(() => { setTimeout(() => { throw new Error('broken on purpose'); }); });
    await heard;
    await expect(everyScreen.holds()).rejects.toThrow(/threw an error: .*broken on purpose/);
  });

  await walk.step('an error stands in the console', async () => {
    await page.evaluate(() => { console.error('written on purpose'); });
    await expect(everyScreen.holds()).rejects.toThrow(/console has an error: .*written on purpose/);
  });

  await walk.step('a request is refused, or gets no answer', async () => {
    await page.evaluate(() => fetch('/not-there'));
    await expect(everyScreen.holds()).rejects.toThrow(/refused: 404 GET .*not-there/);
    await page.route('**/cut-off', (route) => route.abort());
    await page.evaluate(() => fetch('/cut-off').catch(() => undefined));
    await expect(everyScreen.holds()).rejects.toThrow(/A request failed: GET .*cut-off/);
  });

  await walk.step('white', async () => {
    const style = await page.addStyleTag({ content: 'body { background: white; }' });
    await expect(everyScreen.holds()).rejects.toThrow(/white: the look/);
    await style.evaluate((e) => (e as Element).remove());
    await page.evaluate(() => { document.getElementById('root')?.setAttribute('hidden', ''); });
    await expect(everyScreen.holds()).rejects.toThrow(/white: there is not one word/);
    await page.evaluate(() => { document.getElementById('root')?.removeAttribute('hidden'); });
  });
});
