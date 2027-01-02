// Looks whether a new version has arrived where the owner tries the app. src/is-there.ts is the program, and GitHub runs it after each merge.
import { spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { VERSION_PATH } from '@madav-hr-management-v1/shared';

/** The link, from the settings of the project in CLAUDE.md. Undefined: there is nothing to try yet. */
export const linkIn = (settings: string): string | undefined => /^- The link where the owner tries the app:.*?(https?:\/\/[^\s<>()`]+?)[.,]?(?:[\s<>()`]|$)/m.exec(settings)?.[1];

/** Whether the version that runs holds this commit: it is that one, or a later one came already. Main is fetched anew, because the later one can be younger than this copy. */
export function holds(running: string, commit: string): boolean {
  if (running === commit) return true;
  if (!/^[0-9a-f]{40}$/.test(running)) return false;
  const git = (...args: string[]) => spawnSync('git', args, { stdio: 'ignore' }).status === 0;
  git('fetch', '--quiet', 'origin', 'main');
  return git('merge-base', '--is-ancestor', commit, running);
}

interface Wait { limit?: number; pause?: number; isIn?: typeof holds; say?: (line: string) => void }

/** Asks the link again and again which version runs, until this commit is in it. Gives back whether it came in time. */
export async function arrives(link: string, commit: string, { limit = 15 * 60_000, pause = 15_000, isIn = holds, say = console.log }: Wait = {}): Promise<boolean> {
  const end = Date.now() + limit;
  let before = '';
  for (;;) {
    const running = await fetch(new URL(VERSION_PATH, link), { redirect: 'error', signal: AbortSignal.timeout(10_000) })
      .then(async (answer) => {
        const said = answer.ok ? (await answer.json() as { commit?: unknown } | null)?.commit : undefined;
        return typeof said === 'string' ? said : undefined;
      }).catch(() => undefined);
    if (running !== undefined && isIn(running, commit)) {
      say(`The new version is there: ${running}`);
      return true;
    }
    // What a stranger answers is not written down whole.
    const now = running === undefined ? 'Nothing answers there that says its version' : `There is still another version: ${/^[0-9a-f]{7,64}$/.test(running) ? running : 'it does not say which'}`;
    if (now !== before) say(now);
    before = now;
    if (Date.now() + pause > end) return false;
    await wait(pause);
  }
}
