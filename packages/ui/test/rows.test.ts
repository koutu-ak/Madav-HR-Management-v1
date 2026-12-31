import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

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

test('a section names itself with a heading, and its rows are a list', () => {
  const html = show(h(ui.Section, { title: 'The parts', sub: 'All of them.', children: h(ui.Rows, { children: [h(ui.Item, { key: 1, name: 'Screens', sub: 'Well.' }), h(ui.Item, { key: 2, name: 'Rules' })] }) }));
  assert.match(html, /<h2[^>]*>The parts<\/h2>/);
  assert.equal(html.match(/<li /g)?.length, 2);
  assert.equal(words(html), 'The partsAll of them.ScreensWell.Rules');
});

test('a state has its own glyph, so that it is not told by a colour alone', () => {
  const glyphs = (['ok', 'warn', 'bad', 'unknown'] as const).map((state) => /lucide-[\w-]+/.exec(show(h(ui.Item, { state, name: 'Records' })))?.[0]);
  assert.equal(new Set(glyphs).size, 4);
  assert.ok(glyphs.every(Boolean));
});

test('a toast is read aloud, says what to do, and can be closed', () => {
  const html = show(h(ui.Toast, { close: 'Close', onClose: () => undefined, more: 'Number 482913.', action: h(ui.Button, { children: 'Again' }), children: 'It broke.' }));
  assert.match(html, /role="alert"/);
  assert.match(html, /aria-label="Close"/);
  assert.equal(words(html), 'It broke.Number 482913.Again');
});

test('something that went wrong has room for a quiet line, and none is left empty', () => {
  assert.equal(words(show(h(ui.WentWrong, { more: 'Number 482913.', children: 'It broke.' }))), 'It broke.Number 482913.');
  assert.ok(!show(h(ui.WentWrong, { children: 'It broke.' })).includes('went-wrong-more'));
});
