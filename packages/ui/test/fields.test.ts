import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

let vite: ViteDevServer;
let cache: string;
let ui: typeof import('../src/index.ts');
before(async () => {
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

test('a field and a choice stand under their name, which belongs to them, and show what is chosen', () => {
  const nothing = () => undefined;
  const html = renderToStaticMarkup(h(ui.Controls, null,
    h(ui.Field, { kind: 'search', label: 'Person', value: 'ami', onChange: nothing }), h(ui.Field, { kind: 'date', label: 'Day', value: '2026-12-31', onChange: nothing }),
    h(ui.Choice, { label: 'Kept for', value: '12', onChange: nothing, of: [{ value: '12', name: '1 year' }, { value: '24', name: '2 years' }] })));
  assert.match(html, /<label[^>]*>Person<input[^>]*type="search"[^>]*value="ami"[^>]*\/><\/label>/);
  assert.match(html, /<label[^>]*>Day<input[^>]*type="date"[^>]*value="2026-12-31"/);
  assert.match(html, /<label[^>]*>Kept for<select[^>]*><option value="12" selected="">1 year<\/option><option value="24">2 years<\/option><\/select><\/label>/);
});

test('a form is sent with its press. An address and a code are typed as they are, and a phone knows which keys and which code to offer', () => {
  const nothing = () => undefined;
  const html = renderToStaticMarkup(h(ui.Form, { onSubmit: nothing, children: [
    h(ui.Field, { key: 1, kind: 'email', label: 'Email address', value: 'amina@example.com', onChange: nothing }), h(ui.Field, { key: 2, kind: 'code', label: 'Code', value: '', focus: true, onChange: nothing }),
    h(ui.Button, { key: 3, submit: true, children: 'Sign in' }), h(ui.Button, { key: 4, children: 'Another address' }),
  ] }));
  assert.match(html, /^<form[^>]*noValidate=""/i);
  assert.match(html, /<label[^>]*>Email address<input[^>]*type="text"[^>]*autoComplete="email"[^>]*inputMode="email"/i);
  assert.match(html, /<label[^>]*>Code<input[^>]*type="text"[^>]*autoComplete="one-time-code"[^>]*inputMode="numeric"/i);
  assert.match(html, /<button type="submit"[^>]*>Sign in<\/button><button type="button"[^>]*>Another address<\/button>/);
});

test('without a menu the frame has no sidebar and no press for one, and the logo stands at the top', () => {
  const words = { menu: 'Menu', open: 'Open the menu', close: 'Close the menu', madav: 'Madav' };
  const html = renderToStaticMarkup(h(ui.Frame, { words, children: 'The page.' }));
  assert.doesNotMatch(html, /<nav|Open the menu/);
  assert.match(html, /<header[^>]*><img[^>]*alt="Madav"/);
  assert.match(renderToStaticMarkup(h(ui.Frame, { words, menu: 'The places.', children: 'The page.' })), /<nav[^>]*>.*The places\..*Open the menu/);
});

test('the main button is a button of its own kind, as a press and as a link, and no other bears its name', () => {
  assert.match(renderToStaticMarkup(h(ui.Button, { kind: 'primary', submit: true, children: 'Sign in' })), /^<button type="submit" class="button primary"/);
  assert.match(renderToStaticMarkup(h(ui.Button, { kind: 'primary', href: '/', children: 'Home' })), /^<a class="button primary"/);
  assert.match(renderToStaticMarkup(h(ui.Button, { children: 'Another address' })), /class="button"/);
});
