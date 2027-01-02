import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { faultKinds, wording, type FaultKind, type ListedFault, type WatchAnswer } from '@madav-hr-management-v1/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';

let vite: ViteDevServer;
let cache: string;
let WatchView: typeof import('../src/watch.tsx').WatchView;
let View: typeof import('../src/page.tsx').View;
before(async () => {
  // A folder of its own: test files that run at the same time would get in each other's way in the one Vite takes by itself.
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  ({ WatchView } = await vite.ssrLoadModule('/src/watch.tsx') as typeof import('../src/watch.tsx'));
  ({ View } = await vite.ssrLoadModule('/src/page.tsx') as typeof import('../src/page.tsx'));
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});

const well: WatchAnswer = { parts: { screens: 'well', rules: 'well', records: 'well' }, alarms: [], faults: [], whole: true };
const show = (answer: WatchAnswer) => renderToStaticMarkup(createElement(WatchView, answer)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const time = '2026-12-31T10:00:00.000Z';

test('the page for us says of each part how it is, and shows an alarm above everything else', () => {
  assert.match(show(well), /Screens Well\. Rules Well\. Records Well\. .*No faults\./);
  const said = show({ ...well, parts: { screens: 'unknown', rules: 'unknown', records: 'away' }, alarms: [{ kind: 'app-down', place: 'records', since: time }], whole: false });
  assert.ok(said.indexOf(wording.watch.alarm['app-down']) < said.indexOf(wording.watch.parts));
  assert.match(said, /at the records\..*Screens Not known while the records are away\..*Records It cannot be reached now\./);
  assert.ok(said.includes(wording.watch.notWhole) && !said.includes(wording.watch.none), 'it never says "no faults" when it cannot know');
});

test('the trial version says through how many doors the questions came, and whether the setting fits. Elsewhere nothing of it is there', () => {
  const { doors, doorsSet, doorsRight, doorsWrong } = wording.watch;
  assert.ok(!show(well).includes(doors));
  const right = show({ ...well, doors: { set: 2, seen: [{ doors: 2, questions: 48 }, { doors: 3, questions: 2 }] } });
  assert.ok(right.includes(doorsSet('2')) && right.includes(doorsRight) && right.includes('48 of the last questions came through 2.'));
  assert.ok(show({ ...well, doors: { set: 2, seen: [{ doors: 3, questions: 50 }] } }).includes(doorsWrong('3')));
});

test('each kind of fault has its words, with its number, its place and how often it came', () => {
  const faults: ListedFault[] = (Object.keys(faultKinds) as FaultKind[]).map((kind, i) => ({ number: String(100000 + i), kind, place: 'screen people', count: i + 1, first: time, last: time }));
  const said = show({ ...well, faults });
  for (const { number, kind } of faults) assert.ok(said.includes(`${number}. ${wording.watch.kind[kind]}`), kind);
  assert.match(said, /At People\. Once, on /);
  assert.match(said, /At People\. 2 times, the first on /);
  const at = (place: string) => show({ ...well, faults: [{ ...faults[0]!, place }] });
  assert.match(at('/api/greeting'), /At \/api\/greeting\./);
  assert.match(at('shape'), /At the shape of the records\./);
  assert.match(at('screen app'), /At the frame around the pages\./);
  assert.match(at('constructor'), /At constructor\./);
});

test('what cannot be reached is said with the number of the fault', () => {
  assert.ok(renderToStaticMarkup(createElement(View, { answer: { state: 'away' }, number: '482913' })).includes(wording.fault.number('482913')));
});
