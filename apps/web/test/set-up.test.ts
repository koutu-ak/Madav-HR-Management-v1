import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { answerCountries } from '@madav-hr-management-v1/rules';
import { companySettings, nextThings, wording, type SettingsOfCompany } from '@madav-hr-management-v1/shared';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';
import { pageConfig } from '../src/build.ts';
import { WHERE } from '../src/next-where.ts';

let vite: ViteDevServer;
let cache: string;
let country: typeof import('../src/country.tsx');
let setUp: typeof import('../src/set-up.tsx');
let next: typeof import('../src/next.tsx');
let settings: typeof import('../src/settings.tsx');
before(async () => {
  cache = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-vite-'));
  vite = await createServer({ ...pageConfig, cacheDir: cache, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  const load = <T>(file: string) => vite.ssrLoadModule(`/src/${file}`) as Promise<T>;
  country = await load('country.tsx');
  setUp = await load('set-up.tsx');
  next = await load('next.tsx');
  settings = await load('settings.tsx');
});
after(async () => {
  await vite?.close();
  await fs.rm(cache, { recursive: true, force: true });
});
const nothing = () => undefined;
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replaceAll('&#x27;', "'");

test('a country is found by the beginning of a word, without its marks, in its own language and by its code', () => {
  const { countries } = answerCountries('en');
  const first = (typed: string) => country.countriesLike(countries, typed)[0]?.id;
  assert.deepEqual(['germ', 'Deutschland', 'cote d', 'österr', 'sg', 'NEW ZEA', '日本', 'kingdom', 'united states'].map(first), ['DE', 'DE', 'CI', 'AT', 'SG', 'NZ', 'JP', 'GB', 'US']);
  for (const no of ['', '  ', 'xyz', '()', '.*']) assert.deepEqual(country.countriesLike(countries, no), [], no);
});

test('each question says which one it is, and shows what was answered before', () => {
  const view = (question: 'name' | 'size', answers = {}) => renderToStaticMarkup(h(setUp.QuestionView, { question, answers, onGive: nothing, onBack: nothing }));
  assert.match(text(view('name')), /What is your company called\? Question 1 of 3\./);
  assert.match(view('name', { name: 'Blue "Kettle" <b>' }), /value="Blue &quot;Kettle&quot; &lt;b&gt;"/);
  assert.match(view('size', { size: '51-200' }), /<option value="51-200" selected="">/);
  assert.match(text(renderToStaticMarkup(h(setUp.NoInvitation, { signedIn: false }))), /You need an invitation\..*Ask your contact at Madav/);
});

test('what is not built yet says so and cannot be pressed, and what is put away can be brought back', () => {
  const html = renderToStaticMarkup(h(next.NextView, { things: nextThings.map((thing) => ({ thing, ...(thing === 'teams' && { gone: 'put-away' as const }) })), onChange: nothing }));
  const pressed = [...html.matchAll(/aria-label="([^"]*)"/g)].map(([, name]) => name);
  for (const thing of nextThings) {
    const built = WHERE[thing] !== undefined;
    const { openOf, awayOf, backOf, about, later } = wording.next;
    const name = wording.next.thing[thing];
    assert.equal(pressed.includes(openOf(name)), built && thing !== 'teams', thing);
    assert.equal(text(html).includes(`${about[thing]} ${later}`), !built && thing !== 'teams', thing);
    assert.deepEqual([pressed.includes(awayOf(name)), pressed.includes(backOf(name))], [thing !== 'teams', thing === 'teams'], thing);
  }
});

test('the settings show what holds, and where nobody else is there nothing can be handed over', () => {
  // Whatever setting a later step brings has some value too.
  const all: SettingsOfCompany = { ...Object.fromEntries(companySettings.map((one) => [one, '1'])) as SettingsOfCompany, name: 'Blue Kettle', country: 'SG', currency: 'SGD', dates: 'dd.MM.yyyy', numbers: '1.234.567,89', zone: 'Asia/Singapore', size: '1-10' };
  const view = (people: { id: string; name: string }[]) => renderToStaticMarkup(h(settings.SettingsView, { state: 'settings', settings: all, people, first: '1', onChange: async () => undefined }));
  const alone = view([{ id: '1', name: 'fay' }]);
  assert.match(text(alone), /It is \d\d\.\d\d\.\d{4}, \d\d:\d\d there\. A large number looks like this: 1\.234\.567,89\./);
  assert.ok(text(alone).includes(wording.settings.firstAlone) && !alone.includes(`>${wording.settings.handOver}<`));
  const two = view([{ id: '1', name: 'fay' }, { id: '2', name: 'Gus' }]);
  assert.ok(two.includes('<option value="2">Gus</option>') && !two.includes('<option value="1">'));
});
