import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { wording, type LogLine } from '@madav-hr-management-v1/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';

let vite: ViteDevServer;
let cache: string;
let screen: typeof import('../src/log.tsx');
before(async () => {
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  screen = await vite.ssrLoadModule('/src/log.tsx') as typeof screen;
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});

const words = wording.log;
const at = '2026-12-31T10:00:00.000Z';
type Props = Parameters<typeof screen.LogView>[0];
const show = (props: Partial<Props>) => renderToStaticMarkup(createElement(screen.LogView, {
  state: 'log', lines: [], more: false, keep: { months: 24 }, wanted: { person: '', day: '', kind: '' }, onSearch: () => undefined, onMore: () => undefined, onChange: async () => ({}), ...props,
})).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('a line says who, what, when and for whom, and what the app did by itself says so', () => {
  const lines: LogLine[] = [
    { number: 4, at, kind: 'log-removed', fields: { from: '2024-01-02T10:00:00.000Z', to: '2024-02-03T10:00:00.000Z', count: 1200, last: 1200, months: 24 } },
    { number: 3, at, kind: 'log-keep-changed', who: 'Amina Example', fields: { months: 6, before: 12, from: at } },
    { number: 2, at, kind: 'unknown', who: 'Amina Example', forWhom: 'Bo Example', fields: {} },
    { number: 1, at, kind: 'signed-in', who: 'Bo Example', fields: {} },
  ];
  const said = show({ lines });
  assert.match(said, /Removed old lines from the log The app by itself, on Dec 31, 2026, .*\. 1,200 lines, from January 2, 2024 to February 3, 2024\. The log is kept for 2 years\./);
  assert.match(said, /Changed how long the log is kept Amina Example, on .* To 6 months, where it was 1 year\. It counts from December 31, 2026\./);
  assert.match(said, new RegExp(`${words.unknownKind} Amina Example, on [^.]*\\. For Bo Example\\.`));
  assert.match(said, /Signed in Bo Example, on Dec 31, 2026/);
});

test('it says that a shorter time waits, that the log is not whole, that there is nothing, and that nothing was found', () => {
  assert.ok(show({ keep: { months: 24, next: { months: 6, from: at } } }).includes('The log will be kept for 6 months only, from December 31, 2026 on. Until then it is 2 years.'));
  assert.ok(show({ broken: 1234 }).includes(words.broken('1,234')));
  assert.ok(show({ broken: 'keep' }).includes(words.brokenKeep));
  assert.ok(show({ doubt: { number: '482913' } }).includes(`${words.inDoubt} ${wording.fault.number('482913')}`));
  const asked = show({ doubt: { asked: true } });
  assert.ok(asked.includes(words.asked) && !asked.includes(words.inDoubt) && !asked.includes(words.notDone));
  const empty = show({});
  assert.ok(empty.includes(words.none) && !empty.includes(words.search.clear) && !empty.includes(words.more));
  const searched = show({ wanted: { person: 'x', day: '', kind: '' } });
  assert.ok(searched.includes(words.notFound) && searched.includes(words.search.clear));
  assert.ok(show({ more: true }).includes(words.more));
  const failed = show({ more: true, older: { number: '482913' } });
  assert.ok(failed.includes(wording.fault.number('482913')) && !failed.includes(words.more));
});

test('a day is the whole day where the person is, also when the clocks change, and one that is half typed is none', () => {
  const { TZ } = process.env;
  try {
    for (const [zone, day, from, to] of [
      ['Europe/Berlin', '2026-03-29', '2026-03-28T23:00:00.000Z', '2026-03-29T22:00:00.000Z'], ['Asia/Kolkata', '2026-12-31', '2026-12-30T18:30:00.000Z', '2026-12-31T18:30:00.000Z'], ['America/New_York', '2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T05:00:00.000Z'],
    ]) {
      process.env.TZ = zone;
      assert.deepEqual(screen.dayOf(day ?? ''), { from, to }, zone);
    }
  } finally { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; }
  for (const none of ['', '0002-01-01', '20266-01-01', '2026-13-01', 'x']) assert.deepEqual(screen.dayOf(none), {}, none);
});

test('a line about a team says which one, and one with a key of nothing says that it is not known', () => {
  const who = { at, who: 'Amina Example' };
  const said = show({ lines: [
    { number: 3, ...who, kind: 'part-closed', fields: { part: 'team' }, names: { key: { name: 'Now', then: 'Then' } } },
    { number: 2, ...who, kind: 'belonging-changed', forWhom: 'Bo Example', fields: { part: 'place' }, names: { is: { name: 'Mill' } } },
    { number: 1, ...who, kind: 'part-opened', fields: { part: 'nonsense' }, names: { key: {} } },
  ] });
  for (const words of ['Team: “Now”, then called “Then”.', 'For Bo Example. Place: from none to “Mill”.', 'A part of the company: one that is not known.']) assert.ok(said.includes(words), words);
});
