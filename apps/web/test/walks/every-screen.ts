import { expect, type BrowserContext, type Page } from '@playwright/test';

/** An answer a walk has provoked itself, such as the one while the records are away. */
export interface Expected { path: string; status: number }

/** What every screen must hold, whatever it shows. */
export interface EveryScreen {
  /** Looks at the screen as it stands now. Called in each form the walk brings the screen into, and once more by itself at the end. */
  holds(): Promise<void>;
  /** While `work` runs, this answer is no fault. It has to come at least once, so that nothing is allowed that never happens. */
  expecting(answer: Expected, work: () => Promise<void>): Promise<void>;
  /** The person has chosen this face with the switch, or changed the setting. From now on the page has to show it. */
  chooses(face: 'light' | 'dark'): void;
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
        // A colour on its way to another one is not looked at. What breathes for as long as work goes on is not waited for.
        await Promise.all(document.getAnimations().filter((one) => one.effect?.getComputedTiming().endTime !== Infinity).map((one) => one.finished.catch(() => undefined)));
        const root = document.documentElement;
        const name = (e: Element) => `<${e.tagName.toLowerCase()}${e.id && ` id="${e.id}"`}${e.classList.length ? ` class="${e.classList}"` : ''}>`;
        const wide = root.scrollWidth > screen;

        // Which words cannot be read against what lies behind them. Colours are read as the browser draws them.
        const drawing = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const colour = (css: string): number[] => {
          if (!drawing) throw new Error('This browser cannot draw a colour.');
          drawing.clearRect(0, 0, 1, 1);
          drawing.fillStyle = css;
          drawing.fillRect(0, 0, 1, 1);
          const [r = 0, g = 0, b = 0, a = 0] = drawing.getImageData(0, 0, 1, 1).data;
          return [r, g, b, a / 255];
        };
        const over = ([r = 0, g = 0, b = 0, a = 0]: number[], [R = 0, G = 0, B = 0]: number[]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
        const light = (one: number[]) => {
          const [r = 0, g = 0, b = 0] = one.slice(0, 3).map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ways = (e: Element) => { const out: Element[] = []; for (let at: Element | null = e; at; at = at.parentElement) out.unshift(at); return out; };
        const theme = (name: string) => getComputedStyle(root).getPropertyValue(name);
        const accent = colour(theme('--accent')).join();
        // The page you are on in the menu: its accent words stand beside the tint under them, or the bar at their start.
        const secondCue = (e: Element) => {
          const on = e.closest('nav [aria-current]');
          if (!on) return false;
          const bar = getComputedStyle(on, '::before');
          const drawn = (css: string) => (colour(css)[3] ?? 0) > 0;
          return drawn(getComputedStyle(on).backgroundColor) || (bar.content !== 'none' && Number.parseFloat(bar.width) > 0 && drawn(bar.backgroundColor));
        };
        const unread: string[] = [];
        for (const e of document.querySelectorAll('body, body *')) {
          const own = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join(' ').trim();
          const style = getComputedStyle(e);
          // What a menu or a window lies over is not there to be read while it is open.
          if (!own || !e.getClientRects().length || style.visibility !== 'visible' || e.closest('[inert]')) continue;
          const behind = ways(e).reduce((ground, one) => over(colour(getComputedStyle(one).backgroundColor), ground), [255, 255, 255, 1]);
          const [r = 0, g = 0, b = 0, a = 0] = colour(style.color);
          const faded = ways(e).reduce((all, one) => all * Number(getComputedStyle(one).opacity), a);
          const [one, two] = [light(over([r, g, b, faded], behind)), light(behind)];
          const ratio = (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
          const size = Number.parseFloat(style.fontSize);
          // The theme's own accent is under the usual contrast in the light face, and the theme holds: its README has accent words
          // "large or beside a second cue". Large begins at its smallest title.
          const allowed = colour(style.color).join() === accent && faded === 1 && (size >= Number.parseFloat(theme('--size-title-small')) || secondCue(e));
          // The theme's main button, white words on its accent, is fainter too. The owner has decided that it stays as the theme has it: this button alone,
          // in its own two colours, whole and not faded, and with its words in the size the theme gives a button.
          const isMain = e.matches('button.button.primary, a.button.primary') && faded === 1 && colour(style.backgroundColor).join() === accent
            && colour(style.color).join() === colour(theme('--on-accent')).join() && style.fontSize === theme('--size-text').trim();
          if (isMain) continue;
          const need = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
          if (ratio < need && !allowed) unread.push(`"${own.slice(0, 60)}" in ${name(e)}, ${ratio.toFixed(1)} to 1 where ${need} is needed`);
        }
        return {
          wide: wide ? root.scrollWidth : 0,
          widest: wide ? [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > screen).slice(0, 5).map(name) : [],
          unread,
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
      if (seen.unread.length) found.push(`Words cannot be read against their background: ${seen.unread.slice(0, 5).join('; ')}`);
      if (found.length) throw new Error(`Not every screen holds what it must:\n${found.map((one) => `- ${one}`).join('\n')}`);
    },
    async expecting(answer, work) {
      const own = { ...answer, came: 0 };
      expected = own;
      try { await work(); } finally { expected = undefined; }
      if (!own.came) throw new Error(`The answer ${answer.status} of ${answer.path} was expected, and never came.`);
    },
    chooses(next) { face = next; },
    said: () => all.join('\n'),
  };
}
