import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { wording } from '@madav-hr-management-v1/shared';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';

const words = wording.signIn;
let vite: ViteDevServer;
let cache: string;
let page: typeof import('../src/sign-in.tsx');
before(async () => {
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  page = await vite.ssrLoadModule('/src/sign-in.tsx') as typeof page;
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});
const nothing = () => undefined;
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replaceAll('&#x27;', "'");
const code = (more: Partial<Parameters<typeof page.CodeStep>[0]>) => renderToStaticMarkup(h(page.CodeStep, { own: false, onOwn: nothing, onEnter: nothing, onAgain: nothing, onOther: nothing, ...more }));

test('the first step asks for the address, and a browser that has asked for a code begins with the second', () => {
  assert.match(renderToStaticMarkup(h(page.SignIn, {})), new RegExp(`<h1[^>]*>Sign <em>in\\.</em></h1>.*${words.address}.*${words.ask}`));
  const second = text(renderToStaticMarkup(h(page.SignIn, { asked: true })));
  assert.ok(second.includes(words.sentBefore) && second.includes(words.enter));
});

test('the step with the code never says whether the address is known, and leads to the trial emails only where there are some', () => {
  const shown = text(code({ address: 'amina@example.com', again: Date.now() + 42_000 }));
  assert.ok(shown.includes('If amina@example.com can sign in here'));
  assert.match(shown, /A new code can be sent in 4[12] seconds\./);
  assert.ok(!shown.includes(words.again) && !shown.includes(words.trialEmails));
  assert.ok(text(code({ address: 'amina@example.com', again: 0 })).includes(words.again));
  assert.match(code({ trialEmails: true }), /href="\/trial-emails"/);
});

test('what did not work is read aloud at once, with its number where there is one', () => {
  assert.match(code({ said: { words: words.wrong, bad: true } }), /<div role="alert">.*This code is not right/);
  assert.match(code({ said: { words: words.notDone, bad: true, number: '123456' } }), /role="alert".*123456/);
  assert.match(code({ said: { words: words.second, bad: false } }), /<p role="status">That was right/);
});

test('the page of who is signed in names the person and the company, the other companies only where there are some, and both ways out', () => {
  const [bakery, travel] = [{ id: '1', name: 'Paper Lantern Bakery' }, { id: '2', name: 'Seven Kites Travel' }];
  const one = text(renderToStaticMarkup(h(page.Account, { state: 'signed-in', who: 'x', name: 'Amina Example', company: bakery, companies: [bakery] })));
  assert.ok(one.includes('As Amina Example, in Paper Lantern Bakery.') && one.includes(wording.account.out) && one.includes(wording.account.everywhere) && !one.includes(wording.account.companies));
  const two = renderToStaticMarkup(h(page.Account, { state: 'signed-in', who: 'x', name: 'Eli Example', company: bakery, companies: [bakery, travel] }));
  assert.match(two, /aria-label="Open Seven Kites Travel"/);
  assert.doesNotMatch(two, /aria-label="Open Paper Lantern Bakery"/);
  const choose = renderToStaticMarkup(h(page.ChooseCompany, { companies: [bakery, travel] }));
  assert.match(choose, /Open Paper Lantern Bakery.*Open Seven Kites Travel/);
});
