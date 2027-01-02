import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

// The objects are .tsx files, which Node.js cannot read by itself.
let vite: ViteDevServer;
let cache: string;
let ui: typeof import('../src/index.ts');
before(async () => {
  // A folder of its own: test files that run at the same time would get in each other's way in the one Vite takes by itself.
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({
    cacheDir: cache,
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, envDir: false, logLevel: 'warn', plugins: [react()],
    appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
  });
  ui = await vite.ssrLoadModule('/src/index.ts') as typeof ui;
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});

const show = (what: ReactElement) => renderToStaticMarkup(what);
const words = (html: string) => html.replace(/<[^>]*>/g, '');

test('a page has its title, with the last word in the accent, one line under it, and what it holds', () => {
  const html = show(h(ui.Page, { title: 'Your people.', sub: 'One record each.' }, 'All of them'));
  assert.match(html, /<h1[^>]*>Your <em>people\.<\/em><\/h1>/);
  assert.equal(words(html), 'Your people.One record each.All of them');
  assert.ok(!show(h(ui.Page, null, 'Not known yet')).includes('<h1'), 'no empty title');
});

test('the three quiet forms say what they are given, and something that went wrong offers what a person can do', () => {
  assert.equal(words(show(h(ui.Loading, null, 'One moment.'))), 'One moment.');
  assert.equal(words(show(h(ui.Empty, { name: 'Nobody here.', children: 'Add somebody.' }))), 'Nobody here.Add somebody.');
  assert.match(show(h(ui.WentWrong, { action: h(ui.Button, { children: 'Try again' }), children: 'It broke.' })), /<svg.*It broke\..*<button[^>]*>Try again<\/button>/);
  assert.match(show(h(ui.WentWrong, { trying: true, children: 'It comes back.' })), /class="dot"/);
});

test('the switch of the face shows the one it changes to, and says so', () => {
  const said = { toLight: 'To light', toDark: 'To dark' };
  assert.match(show(h(ui.FaceSwitch, { face: 'dark', words: said, onChange: () => undefined })), /aria-label="To light".*lucide-sun/);
  assert.match(show(h(ui.FaceSwitch, { face: 'light', words: said, onChange: () => undefined })), /aria-label="To dark".*lucide-moon/);
});

test('a row of the menu is a real link, and the page you are on is marked', () => {
  const row = (on: boolean) => show(h(ui.Li, { icon: ui.icons.House, href: '/people', on, children: 'People' }));
  assert.match(row(true), /<a class="li" href="\/people" aria-current="page">/);
  assert.ok(!row(false).includes('aria-current'));
});

test('the frame has a quiet line over the page only where it is given one', () => {
  const menu = { menu: 'Menu', open: 'Open', close: 'Close', madav: 'Madav' };
  const frame = (note?: string) => show(h(ui.Frame, { words: menu, menu: null, note, children: 'The page' }));
  assert.match(frame('Made up.'), /<\/header><p class="frame-note">Made up\.<\/p>The page/);
  assert.ok(!frame().includes('frame-note'));
});

test('no style has a colour, a size or a font of its own, and none counts on left and right', async () => {
  const folder = fileURLToPath(new URL('../src/', import.meta.url));
  const files = (await fs.readdir(folder)).filter((name) => name.endsWith('.css'));
  assert.ok(files.length > 3);
  for (const name of files) {
    const css = (await fs.readFile(folder + name, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    // A hairline is 1px. The width at which the menu folds away is the mock-up's: the theme names none.
    const known = css.replaceAll('1px solid', '').replaceAll('(max-width: 900px)', '');
    assert.deepEqual(known.match(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|\b\d*\.?\d+(?:px|r?em|pt|ch|m?s)\b(?<!\b0s)/gi) ?? [], [], name);
    assert.deepEqual(css.match(/\b(?:left|right)\b/g) ?? [], [], name);
    assert.deepEqual([...css.matchAll(/font(?:-family)?:([^;]*);/g)].filter((m) => !m[1]?.includes('var(--font-')).map((m) => m[0]), [], name);
  }
});
