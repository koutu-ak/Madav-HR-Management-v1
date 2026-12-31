import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { wording } from '@madav-hr-management-v1/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';
import { buildPage } from '../src/index.ts';

let vite: ViteDevServer;
let cache: string;
let View: typeof import('../src/page.tsx').View;
let folder: string;
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  // A folder of its own: test files that run at the same time would get in each other's way in the one Vite takes by itself.
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  ({ View } = await vite.ssrLoadModule('/src/page.tsx') as typeof import('../src/page.tsx'));
});
after(async () => {
  await vite?.close();
  await fs.rm(folder, { recursive: true, force: true });
  await fs.rm(cache, { recursive: true, force: true });
});

const words = (html: string) => html.replace(/<[^>]*>/g, '');

test('the page has three forms, and none of them is empty', () => {
  const show = (answer: Parameters<typeof View>[0]['answer']) => renderToStaticMarkup(createElement(View, { answer }));
  assert.equal(words(show(undefined)), wording.loading);
  assert.equal(words(show({ state: 'greeting', greeting: 'Good morning, all.' })), 'Good morning, all.');
  assert.match(show({ state: 'greeting', greeting: 'Good morning, all.' }), /<em>all\.<\/em>/);
  assert.equal(words(show({ state: 'away' })), wording.away.title + wording.away.line);
});

test('the built page says something before its program arrives, and carries the theme in both faces', async () => {
  await buildPage(folder);
  const html = await fs.readFile(path.join(folder, 'index.html'), 'utf8');
  assert.ok(html.includes(`<title>${wording.appName}</title>`));
  assert.ok(html.includes(`<div id="root">${wording.loading}</div>`));

  const assets = await fs.readdir(path.join(folder, 'assets'));
  const css = await fs.readFile(path.join(folder, 'assets', assets.find((name) => name.endsWith('.css')) ?? ''), 'utf8');
  assert.match(css, /--canvas:/);
  assert.match(css, /prefers-color-scheme:\s*light/);
  assert.ok(assets.some((name) => /^fraunces-roman.*\.woff2$/.test(name)));
  // Every value a screen names is one the theme has.
  const has = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const named = [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);
  assert.ok(named.length > 10);
  assert.deepEqual(named.filter((name) => !has.has(name)), []);
});
