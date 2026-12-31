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
