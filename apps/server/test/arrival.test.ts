import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { arrives, holds, linkIn } from '../src/arrival.ts';
import { ROOT } from './render.ts';

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);

/** A place that says these versions, one after the other, and then the last one again and again. */
async function place(...versions: (string | undefined)[]) {
  const server = http.createServer((request, response) => {
    const commit = versions.length > 1 ? versions.shift() : versions[0];
    response.writeHead(commit === undefined || request.url !== '/api/version' ? 502 : 200).end(JSON.stringify({ commit }));
  });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  return { link: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, close: () => { server.close(); server.closeAllConnections(); } };
}
async function asked(versions: (string | undefined)[], limit = 2000) {
  const { link, close } = await place(...versions);
  const said: string[] = [];
  try {
    return { came: await arrives(link, NEW, { limit, pause: 20, isIn: (running, commit) => running === commit, say: (line) => { said.push(line); } }), said };
  } finally { close(); }
}

test('the new version comes after a while, also when nothing answers in between', async () => {
  const { came, said } = await asked([OLD, OLD, undefined, NEW]);
  assert.equal(came, true);
  assert.deepEqual(said, [`There is still another version: ${OLD}`, 'Nothing answers there that says its version', `The new version is there: ${NEW}`]);
});

test('the new version did not start, so the one before stays: that is red in time', async () => {
  assert.equal((await asked([OLD], 200)).came, false);
  assert.equal((await asked([undefined], 200)).came, false);
  // Whatever a stranger says there is not written down.
  assert.deepEqual((await asked(['<b>anything</b>'], 100)).said, ['There is still another version: it does not say which']);
});

test('a later version holds the commit too, an earlier one and a strange one do not', () => {
  const git = (...args: string[]) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  const now = git('rev-parse', 'HEAD');
  assert.equal(holds(now, now), true);
  assert.equal(holds(OLD, now), false);
  assert.equal(holds('unknown', now), false);
  assert.equal(holds('--help', now), false);
  const before = git('rev-parse', '--verify', '--quiet', 'HEAD^');
  // GitHub gives a check of one branch a single commit.
  if (before) {
    assert.equal(holds(now, before), true);
    assert.equal(holds(before, now), false);
  }
});

test('the link stands in CLAUDE.md. Without one there is nothing to ask', () => {
  const line = (what: string) => `# x\n- The link where the owner tries the app: ${what}\n- Going live: https://another.example\n`;
  assert.equal(linkIn(line('(nothing to try yet)')), undefined);
  for (const what of ['https://a-trial.example', 'https://a-trial.example.', '`https://a-trial.example`', '<https://a-trial.example> (the trial version)']) assert.equal(linkIn(line(what)), 'https://a-trial.example', what);
});

test('no check that waits for Render stands on the commit Render waits for', async () => {
  const folder = path.join(ROOT, '.github', 'workflows');
  const text = await fs.readFile(path.join(folder, 'arrival.yml'), 'utf8');
  const events = /\non:\n([^]*?)\n\S/.exec(text)?.[1] ?? '';
  assert.deepEqual(events.match(/^ {2}\w+/gm), ['  pull_request'], 'a push, a time of day and another run would all put it there');
  for (const name of await fs.readdir(folder)) if (name !== 'arrival.yml') assert.doesNotMatch(await fs.readFile(path.join(folder, name), 'utf8'), /is-there\.ts/, name);
  // A branch pushed just as it came from main: its checks would stand on that commit, and a newer push would break them off.
  for (const name of ['parts.yml', 'walks.yml']) {
    const jobs = (await fs.readFile(path.join(folder, name), 'utf8')).split(/\njobs:\n/)[1] ?? '';
    for (const job of jobs.split(/^(?= {2}\w+:$)/m).filter((one) => one.trim())) assert.ok(/needs: find/.test(job) || job.includes("github.event_name != 'push' || github.event.commits[0]"), `${name}: ${job.split('\n')[0]}`);
  }
});
