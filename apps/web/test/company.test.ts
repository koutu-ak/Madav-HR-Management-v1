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

let vite: ViteDevServer;
let screen: typeof import('../src/company.tsx');
let folder: string;
let NotThere: typeof import('../src/not-there.tsx').NotThere;
before(async () => {
  // A folder of its own: test files that run at the same time would get in each other's way in the one Vite takes by itself.
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: folder, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  screen = await vite.ssrLoadModule('/src/company.tsx') as typeof import('../src/company.tsx');
  ({ NotThere } = await vite.ssrLoadModule('/src/not-there.tsx') as typeof import('../src/not-there.tsx'));
});
after(async () => {
  await vite?.close();
  await fs.rm(folder, { recursive: true, force: true });
});

test('the key stands behind the address of the companies, and nowhere else', () => {
  assert.equal(screen.companyAt('/companies/abc'), 'abc');
  for (const other of ['/companies', '/', '/people/abc', '/companies/abc/people', '/x/companies/abc']) assert.equal(screen.companyAt(other), undefined, other);
});

test('the page of a company has four forms, and what is not there looks as any address that does not exist', () => {
  const show = (seen: Parameters<typeof screen.CompanyView>[0]['seen']) => renderToStaticMarkup(createElement(screen.CompanyView, { seen }));
  const words = (html: string) => html.replace(/<[^>]*>/g, '');
  assert.equal(words(show(undefined)), wording.loading);
  assert.equal(words(show({ answer: { state: 'company', name: 'Seven Kites Travel' } })), `Seven Kites Travel${wording.company.line}`);
  assert.equal(show('not there'), renderToStaticMarkup(createElement(NotThere)));
  assert.match(words(show('not there')), /^This page does not exist\./);
  assert.equal(words(show({ answer: { state: 'away' }, number: '482913' })), wording.away.title + wording.away.line + wording.fault.number('482913'));
});
