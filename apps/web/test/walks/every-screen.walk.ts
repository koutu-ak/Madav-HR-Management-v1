import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

  await walk.step('words that cannot be read against their background', async () => {
    const good = page.locator('.title');
    for (const [fault, words] of [
      ['.title { color: var(--canvas); }', /cannot be read .*<h1 class="title">, 1\.0 to 1/],
      ['.title { opacity: 0.2; }', /cannot be read .*<h1 class="title">/],
      ['.li-name { color: var(--line-strong); } .sidebar { visibility: visible; opacity: 1; }', /cannot be read .*<span class="li-name">/],
    ] as const) {
      const style = await page.addStyleTag({ content: fault });
      await expect(everyScreen.holds()).rejects.toThrow(words);
      await style.evaluate((e) => (e as Element).remove());
      await everyScreen.holds();
    }
    // In the menu the accent needs its second cue: the tint, or the bar. Without both it is only faint words.
    const shown = '.sidebar { visibility: visible; opacity: 1; background: white; } .li:not([aria-current]) { color: black; }';
    const noTint = '.li[aria-current] { background: none; }';
    const noBar = '.li[aria-current]::before { content: none; }';
    for (const [cues, isFound] of [[noTint, false], [noBar, false], [noTint + noBar, true]] as const) {
      const menu = await page.addStyleTag({ content: `${shown} ${cues}` });
      if (isFound) await expect(everyScreen.holds()).rejects.toThrow(/cannot be read .*"Home" in <span class="li-name">, 2\.\d to 1/);
      else await everyScreen.holds();
      await menu.evaluate((e) => (e as Element).remove());
      await everyScreen.holds();
    }
    // The accent is the theme's for a title. As small reading text it is too faint in the light face.
    const style = await page.addStyleTag({ content: '.title, .title em { font-size: var(--size-text); background: white; color: var(--accent); }' });
    await expect(good).toBeVisible();
    await expect(everyScreen.holds()).rejects.toThrow(/cannot be read .*<em>, 2\.\d to 1 where 4\.5/);
    await style.evaluate((e) => (e as Element).remove());
    await everyScreen.holds();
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

walk('a walk that is left out is red on GitHub', async ({ page }) => {
  await page.goto('/');
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const run = (file: string) => {
    const ran = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--config', 'apps/web/test/walks/faults/faults.config.ts', file], { cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: 'true' } });
    return { code: ran.status, said: ran.stdout + ran.stderr };
  };
  expect(run('nothing-wrong')).toMatchObject({ code: 0 });
  const leftOut = run('left-out');
  expect(leftOut.said).toContain('Left out, and so not checked: a walk somebody has switched off');
  expect(leftOut.said).toContain('Left out, and so not checked: a walk that stops in its middle');
  expect(leftOut.code).toBe(1);
});
