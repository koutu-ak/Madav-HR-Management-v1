import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ask, run } from './program.ts';

let folder: string;
let app: ReturnType<typeof run>;
const running = /Open this in your browser: (\S+)/;

before(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-try-'));
});
after(async () => {
  if (app && app.child.exitCode === null) await app.stop();
  await fs.rm(folder, { recursive: true, force: true });
});

test('one command starts everything, a changed greeting is kept, and a start that was cut off does no harm', async () => {
  app = run('try.ts', [folder]);
  let address = (await app.until(running))[1] ?? '';
  assert.match(await (await fetch(address)).text(), /<div id="root">/);
  assert.equal((await ask(address))[0], 200);

  app.type('greeting Good morning, all.');
  await app.until(/greeting is changed/);
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Good morning, all.' }]);

  const second = run('try.ts', [folder]);
  assert.equal(await second.ended, 1);
  assert.match(second.said(), /running already/);

  app.child.kill('SIGKILL');   // its PostgreSQL is left behind
  await app.ended;
  app = run('try.ts', [folder]);
  address = (await app.until(running))[1] ?? '';
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Good morning, all.' }]);

  app.type('away');
  await app.until(/records are away/);
  assert.equal((await ask(address))[0], 503);
  app.type('greeting Too early.\nback\ngreeting Back again.');   // several lines at once keep their order
  await app.until(/records are away\. Type "back" first[^]*records are back[^]*greeting is changed/);
  assert.deepEqual(await ask(address), [200, { state: 'greeting', greeting: 'Back again.' }]);

  assert.equal(await app.stop(), 0);
  await assert.rejects(fs.access(path.join(folder, 'records', 'postmaster.pid')), 'PostgreSQL is stopped with it');
  assert.doesNotMatch(app.said(), /NOTICE|Warning|Error/);
});
