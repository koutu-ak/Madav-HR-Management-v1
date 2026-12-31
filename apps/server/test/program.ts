// Runs one of the server's programs as a person or a machine runs it, for the tests.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

export function run(file: 'main.ts' | 'try.ts', args: string[], settings: Record<string, string> = {}) {
  const program = fileURLToPath(new URL(`../src/${file}`, import.meta.url));
  settings = withBothRoles(settings);
  const { DATABASE_URL, HOST, PORT, PAGE_FOLDER, ...rest } = process.env;
  const child = spawn(process.execPath, [program, ...args], { env: { ...rest, ...settings } });
  let said = '';
  child.stdout.on('data', (part) => { said += part; });
  child.stderr.on('data', (part) => { said += part; });
  const ended = once(child, 'close').then(([code]) => code as number | null);
  return {
    child,
    ended,
    said: () => said,
    type: (line: string) => child.stdin.write(`${line}\n`),
    /** Waits until it has said something, and gives back what was found. */
    async until(what: RegExp): Promise<RegExpExecArray> {
      for (let i = 0; i < 600; i += 1) {
        const found = what.exec(said);
        if (found) return found;
        if (child.exitCode !== null) break;
        await new Promise((next) => { setTimeout(next, 50); });
      }
      throw new Error(`It never said ${what}. It said:\n${said}`);
    },
    async stop(): Promise<number | null> {
      child.kill('SIGTERM');
      return ended;
    },
  };
}

/** Asks for the greeting: the status and what came back. */
export async function ask(address: string): Promise<[number, unknown]> {
  const response = await fetch(`${address}/api/greeting`);
  return [response.status, await response.json()];
}

/** The app asks with a role of its own. Where a test names the superuser of the records for trying alone, that one shapes them and the app's role asks. */
function withBothRoles(settings: Record<string, string>): Record<string, string> {
  const { DATABASE_URL: address = '', SHAPE_DATABASE_URL } = settings;
  if (SHAPE_DATABASE_URL !== undefined || !URL.canParse(address) || new URL(address).username !== 'trying') return settings;
  return { ...settings, DATABASE_URL: Object.assign(new URL(address), { username: 'madav_app' }).href, SHAPE_DATABASE_URL: address };
}
