import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildPage } from '../src/index.ts';

test('the page is the real one, whatever NODE_ENV says around it, and NODE_ENV is as it was afterwards', { timeout: 60_000 }, async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-build-'));
  const before = process.env.NODE_ENV;
  // A built file carries its content in its name.
  const built = async (env: string | undefined) => {
    if (env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = env;
    await buildPage(folder);
    assert.equal(process.env.NODE_ENV, env);
    return (await fs.readdir(path.join(folder, 'assets'))).sort();
  };
  try {
    const real = await built('production');
    assert.ok(real.some((name) => name.endsWith('.js')));
    assert.deepEqual(await built('development'), real);
    assert.deepEqual(await built(undefined), real);
  } finally {
    if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before;
    await fs.rm(folder, { recursive: true, force: true });
  }
});
