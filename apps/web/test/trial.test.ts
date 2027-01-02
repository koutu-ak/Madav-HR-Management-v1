import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { isTrialAnswer, wording, type TrialAnswer } from '@madav-hr-management-v1/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';

let vite: ViteDevServer;
let cache: string;
let screen: typeof import('../src/trial.tsx');
before(async () => {
  // A folder of its own: test files that run at the same time would get in each other's way in the one Vite takes by itself.
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  screen = await vite.ssrLoadModule('/src/trial.tsx') as typeof screen;
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});

const company = { id: 'c1', name: 'Seven Kites Travel' };
const well: Extract<TrialAnswer, { state: 'trial' }> = { state: 'trial', people: [{ id: 'p1', name: 'Chen Example', company }], now: '2027-02-11T12:00:00.000Z', ahead: 40 };
const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const line = (answer?: TrialAnswer) => plain(renderToStaticMarkup(createElement(screen.TrialLine, { answer, here: true }))).trim();
const page = (answer: TrialAnswer, more = {}) => renderToStaticMarkup(createElement(screen.TrialPage, { answer, change: async () => undefined, ...more }));

test('the line says that it is a trial, also while nothing is known, and names the day only when it was moved', () => {
  for (const answer of [undefined, { state: 'away' }, { ...well, ahead: 0 }] as const) assert.equal(line(answer), wording.trial.line);
  assert.equal(line(well), `${wording.trial.line} The day was moved here. It is February 11, 2027.`);
});

test('a day that was typed is so many days ahead, over the end of a month, a year and summer time', () => {
  const today = { now: new Date(2027, 0, 30, 23, 30).toISOString(), ahead: 0 };
  for (const [day, days] of [['2027-01-30', 0], ['2027-01-31', 1], ['2027-02-28', 29], ['2027-07-30', 181], ['2028-01-30', 365], ['2037-01-27', 3650]] as const) assert.equal(screen.aheadOf(day, today), days, day);
  for (const wrong of ['', '2027-01', '2027-01-29', '2037-01-28', '0027-02-01', 'tomorrow']) assert.equal(screen.aheadOf(wrong, today), undefined, wrong);
  // The day was moved before: it still counts from the real today.
  assert.equal(screen.aheadOf('2027-02-01', { now: new Date(2027, 2, 11, 23, 30).toISOString(), ahead: 40 }), 2);
});

test('the page leads to the company and its log only for somebody, and back to today only when the day was moved', () => {
  const nobody = page({ ...well, ahead: 0 });
  assert.ok(!nobody.includes(wording.trial.company) && !nobody.includes(wording.trial.back));
  const chen = page({ ...well, me: 'p1' });
  assert.match(chen, /href="\/companies\/c1"/);
  assert.match(chen, /href="\/log"/);
  assert.ok(chen.includes(wording.trial.back) && plain(chen).includes('That is 40 days ahead.'));
  assert.ok(plain(page({ state: 'away' }, { number: '482913' })).includes(wording.fault.number('482913')));
  assert.ok(plain(page(well, { failed: true, number: '482913' })).includes(wording.trial.notDone));
});

test('an answer is looked at before it is believed', () => {
  assert.ok(isTrialAnswer(well) && isTrialAnswer({ state: 'away' }));
  for (const wrong of [null, {}, { ...well, now: 'x' }, { ...well, ahead: '1' }, { ...well, people: {} }]) assert.ok(!isTrialAnswer(wrong));
});
