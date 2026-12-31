import { expect, type BrowserContext, type Page } from '@playwright/test';

/** An answer a walk has provoked itself, such as the one while the records are away. */
export interface Expected { path: string; status: number }

/** What every screen must hold, whatever it shows. */
export interface EveryScreen {
  /** Looks at the screen as it stands now. Called in each form the walk brings the screen into, and once more by itself at the end. */
  holds(): Promise<void>;
  /** While `work` runs, this answer is no fault. It has to come at least once, so that nothing is allowed that never happens. */
  expecting(answer: Expected, work: () => Promise<void>): Promise<void>;
  /** All the page has said and asked, for whoever looks for a fault. */
  said(): string;
}

export function watchEveryScreen(context: BrowserContext, page: Page, face: 'light' | 'dark'): EveryScreen {
  const all: string[] = [];
  const open = new Set<unknown>();
  let faults: string[] = [];
  let expected: (Expected & { came: number }) | undefined;

  const fault = (what: string) => { all.push(`FAULT  ${what}`); faults.push(what); };
  const isExpected = (url: string) => expected !== undefined && URL.canParse(url) && new URL(url).pathname === expected.path;

  context.on('weberror', (thrown) => fault(`The page threw an error: ${thrown.error().stack ?? thrown.error()}`));
  context.on('console', (message) => {
    const words = `${message.type()}: ${message.text()} (${message.location().url})`;
    // The browser writes an answer such as 503 into its console as well.
    const known = isExpected(message.location().url) && message.text().includes(`status of ${expected?.status}`);
    if (message.type() === 'error' && !known) fault(`The browser's console has an error: ${words}`);
    else all.push(`console  ${words}`);
  });
  context.on('request', (request) => open.add(request));
  context.on('requestfinished', (request) => open.delete(request));
  context.on('requestfailed', (request) => {
    open.delete(request);
    fault(`A request failed: ${request.method()} ${request.url()} (${request.failure()?.errorText})`);
  });
  context.on('response', (response) => {
    const words = `${response.status()} ${response.request().method()} ${response.url()}`;
    if (response.status() < 400) all.push(`answer  ${words}`);
    else if (expected && isExpected(response.url()) && response.status() === expected.status) {
      expected.came += 1;
      all.push(`expected  ${words}`);
    } else fault(`A request was refused: ${words}`);
  });

  return {
    async holds() {
      // A screen is looked at once all it asked for has arrived.
      await expect.poll(() => open.size, { message: 'the page is still waiting for an answer' }).toBe(0);
      const width = page.viewportSize()?.width ?? 0;
      const seen = await page.evaluate(async (screen) => {
        await document.fonts.ready;
        const root = document.documentElement;
        const name = (e: Element) => `<${e.tagName.toLowerCase()}${e.id && ` id="${e.id}"`}${e.classList.length ? ` class="${e.classList}"` : ''}>`;
        const wide = root.scrollWidth > screen;
        return {
          wide: wide ? root.scrollWidth : 0,
          widest: wide ? [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > screen).slice(0, 5).map(name) : [],
          words: document.body.innerText.trim(),
          background: getComputedStyle(document.body).backgroundColor,
          face: getComputedStyle(root).colorScheme,
        };
      }, width);
      const found = faults;
      faults = [];
      if (seen.wide) found.push(`The page is wider than the screen: ${seen.wide} of ${width} points. Beyond the edge: ${seen.widest.join(', ')}`);
      if (!seen.words) found.push('The page is white: there is not one word on it.');
      if (['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)'].includes(seen.background)) found.push('The page is white: the look of the House theme is not there.');
      if (seen.face !== face) found.push(`The page shows its ${seen.face} face, and the person has chosen ${face}.`);
      if (found.length) throw new Error(`Not every screen holds what it must:\n${found.map((one) => `- ${one}`).join('\n')}`);
    },
    async expecting(answer, work) {
      const own = { ...answer, came: 0 };
      expected = own;
      try { await work(); } finally { expected = undefined; }
      if (!own.came) throw new Error(`The answer ${answer.status} of ${answer.path} was expected, and never came.`);
    },
    said: () => all.join('\n'),
  };
}
