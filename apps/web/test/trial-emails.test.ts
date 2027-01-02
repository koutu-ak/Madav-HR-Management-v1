import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { emailStates, wording, type TrialEmail } from '@madav-hr-management-v1/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';

let vite: ViteDevServer;
let cache: string;
let page: typeof import('../src/trial-emails.tsx');
before(async () => {
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  page = await vite.ssrLoadModule('/src/trial-emails.tsx') as typeof page;
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});

const words = wording.trialEmails;
const asked = '2027-01-02T09:14:00.000Z';
const email = (i: number, more: Partial<TrialEmail> = {}): TrialEmail => ({ mark: String(i), kind: 'test', to: `person-${i}@example.com`, state: 'sent', asked, content: { subject: `Email ${i}`, text: 'x', html: `<p>Number ${i}</p>` }, ...more });
const show = (emails: TrialEmail[], more: { waiting?: number; asked?: { state: 'asked' | 'unknown'; number?: string } } = {}) => renderToStaticMarkup(createElement(page.TrialEmailsView, { state: 'emails', emails, waiting: 0, face: 'light', onAsk: () => undefined, ...more }));
const said = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('the page says that these are trial emails and that none was sent, also while there is none', () => {
  assert.ok(said(show([])).includes(words.line) && said(show([])).includes(words.none));
});

test('the newest stands there as it looks, each one says how it is, and its press says which one it shows', () => {
  const html = show(emailStates.map((state, i) => email(i, { state })), { waiting: 1 });
  assert.match(html, /srcDoc="&lt;p&gt;Number 0&lt;\/p&gt;"/);
  assert.match(html, /sandbox="(?!.*allow-scripts)[^"]*"/, 'no program in an email runs');
  for (const state of emailStates) assert.ok(said(html).includes(words.state[state]), state);
  assert.ok(said(html).includes(words.waiting('1', true)));
  assert.ok(html.includes('aria-label="Show “Email 3”, to person-3@example.com"'));
});

test('an email whose words are gone is shown as such, and cannot be opened', () => {
  const html = show([email(1, { content: undefined })]);
  assert.ok(said(html).includes(words.noContent) && !html.includes('<iframe') && !html.includes('aria-label="Show'));
});

test('the email is seen in the face the page has, with the logo of the theme', () => {
  const html = '@media (prefers-color-scheme: dark){} <img src="cid:madav-logo">';
  assert.match(page.asSeen(html, 'dark'), /@media all\{\} <img src="(?!cid:)[^"]+"/);
  assert.match(page.asSeen(html, 'light'), /@media not all\{\}/);
});

test('no answer to the press: nobody says that it was asked for, and the number of the fault stands there', () => {
  const text = said(show([], { asked: { state: 'unknown', number: '482913' } }));
  assert.ok(text.includes(words.unknown) && text.includes('482913') && !text.includes(words.asked));
});
