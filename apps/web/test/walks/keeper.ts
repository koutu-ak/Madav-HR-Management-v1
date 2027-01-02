// Runs `npm start` for one walk, in a new folder of its own, and leaves nothing behind.
// It is a process beside the walk: when the walk ends or is broken off, however hard, its input closes, and it clears up.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const PATIENCE = 15_000;

const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-walk-'));
const npm = spawn('npm', ['start', '--', ...process.argv.slice(2), folder], {
  cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
  // npm tells only the shell it started to stop. Another shell stays between npm and the app and ends alone,
  // and the app runs on. This one gives its place to the app, so the app itself hears it.
  env: { ...process.env, npm_config_script_shell: 'bash' },
  stdio: ['pipe', 'inherit', 'inherit'],
  detached: true,   // a group of its own, so that all of it can be found again
});
const ended = once(npm, 'close');
npm.stdin.on('error', () => undefined);   // it has ended already, and is asked nothing more

process.stdin.on('data', (typed) => npm.stdin.write(typed));
await Promise.race([once(process.stdin, 'close'), ended]);

const tell = (signal: NodeJS.Signals | 0): boolean => {
  try { return npm.pid !== undefined && process.kill(-npm.pid, signal); } catch { return false; }
};
const gone = async (): Promise<boolean> => {
  for (const end = Date.now() + PATIENCE; tell(0); await wait(50)) if (Date.now() > end) return false;
  return true;
};

npm.kill('SIGTERM');
await Promise.race([ended, wait(PATIENCE, undefined, { ref: false })]);
// Broken off in the middle of its start, the app can leave its PostgreSQL. That one is ended here.
const clean = !tell(0);
if (!clean) {
  tell('SIGINT');
  if (!await gone()) { tell('SIGKILL'); await gone(); }
}
await fs.rm(folder, { recursive: true, force: true });
process.exit(clean ? 0 : 1);
