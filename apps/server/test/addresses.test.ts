import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { startServer, type RunningServer } from '../src/server.ts';

const PAGE = '<p>The page.</p>';
let folder: string;
let server: RunningServer;
before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), PAGE);
  // The records are not needed to hand out the page: nothing answers there.
  server = await startServer({ databaseUrl: 'postgres://nobody@127.0.0.1:1/none', host: '127.0.0.1', port: 0, pageFolder: folder }, { log: false });
});
after(async () => {
  await server?.close();
  await fs.rm(folder, { recursive: true, force: true });
});

const ask = (where: string, accept: string, method = 'GET') => fetch(server.address + where, { method, headers: { accept } });
const BROWSER = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';

test('a browser that opens any address gets the page, asked for anew each time', async () => {
  for (const where of ['/', '/people', '/people/', '/nowhere/at/all?from=mail', '/apiary']) {
    const answer = await ask(where, BROWSER);
    assert.equal(answer.status, 200, where);
    assert.equal(await answer.text(), PAGE, where);
    assert.equal(answer.headers.get('cache-control'), 'no-cache', where);
    assert.match(answer.headers.get('content-type') ?? '', /^text\/html/, where);
  }
});

test('what is unknown under /api/, a file that is missing, and anything but opening a page stay an error', async () => {
  for (const [where, accept, method] of [
    ['/api/nothing', BROWSER], ['/api/nothing', '*/*'], ['/api', BROWSER], ['/api?x=1', BROWSER],
    ['/assets/page-of-yesterday.js', '*/*'], ['/assets/page-of-yesterday.js', BROWSER], ['/people', 'application/json'], ['/people', BROWSER, 'POST'],
  ] as const) {
    const answer = await ask(where, accept, method);
    assert.equal(answer.status, 404, `${method ?? 'GET'} ${where}`);
    assert.equal(((await answer.json()) as { statusCode: number }).statusCode, 404);
  }
});
