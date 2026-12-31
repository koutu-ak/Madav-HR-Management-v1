import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { openRecords, startTryingRecords, type Records, type TryingRecords } from '@madav-hr-management-v1/records';
import { ask, run } from './program.ts';

let pageFolder: string;
let trying: TryingRecords;
let records: Records;
let server: ReturnType<typeof run>;
let address: string;

const start = async () => {
  server = run('main.ts', [], { DATABASE_URL: trying.address, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: pageFolder });
  address = (await server.until(/listening at (http:[^"\s]+)/))[1] ?? '';
};

before(async () => {
  pageFolder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.mkdir(path.join(pageFolder, 'assets'));
  await fs.writeFile(path.join(pageFolder, 'index.html'), '<p>The page.</p>');
  await fs.writeFile(path.join(pageFolder, 'assets', 'page-1.css'), 'p {}');
  trying = await startTryingRecords();
  records = openRecords(trying.address, { onLost: () => undefined });
  await records.shape();
  await records.changeGreeting('Hello.');
  await start();
});
after(async () => {
  server?.child.kill('SIGKILL');
  await records?.close();
  await trying?.stop();
  await fs.rm(pageFolder, { recursive: true, force: true });
});

test('the page is served, asked for anew each time, and its built files are kept', async () => {
  const page = await fetch(address);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), '<p>The page.</p>');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.match((await fetch(`${address}/assets/page-1.css`)).headers.get('cache-control') ?? '', /immutable/);
  assert.equal((await fetch(`${address}/api/nothing`)).status, 404);
});

test('the greeting comes from the records, and a changed one is answered next', async () => {
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Hello.' }]);
  await records.changeGreeting('Good morning.');
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Good morning.' }]);
});

test('many ask at once, and each gets the answer', async () => {
  await records.changeGreeting('Hello.');
  const answers = await Promise.all(Array.from({ length: 40 }, () => ask(address)));
  for (const answer of answers) assert.deepEqual(answer, [200, { state: 'greeting', greeting: 'Hello.' }]);
});

test('the records go away and come back: it is said, the program lives on, and the greeting returns', async () => {
  await records.changeGreeting('Hello.');
  await ask(address);
  await trying.away();
  assert.deepEqual(await ask(address), [503, { state: 'away' }]);
  assert.deepEqual(await ask(address), [503, { state: 'away' }]);
  assert.equal(server.child.exitCode, null);
  await trying.back();
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Hello.' }]);
});

test('it stops cleanly when told to, and starts while the records are away', async () => {
  assert.equal(await server.stop(), 0);
  await trying.away();
  await start();
  assert.equal((await ask(address))[0], 503);
  assert.equal((await fetch(address)).status, 200);
  await trying.back();
  assert.equal((await ask(address))[0], 200);
  assert.equal(await server.stop(), 0);
  assert.ok(!server.said().includes('for-trying-only'), 'the password of the records is never written down');
});
