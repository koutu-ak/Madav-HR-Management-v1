// Says whether a commit runs where the owner tries the app: node apps/server/src/is-there.ts <commit>
// It waits up to 15 minutes for it. Red: it did not come. There is no link yet: that is said, and is no fault.
import fs from 'node:fs';
import { arrives, linkIn } from './arrival.ts';

const [commit = ''] = process.argv.slice(2);
const link = linkIn(fs.readFileSync(new URL('../../../CLAUDE.md', import.meta.url), 'utf8'));
if (!/^[0-9a-f]{40}$/.test(commit)) {
  console.error('Name the whole commit: node apps/server/src/is-there.ts <commit>');
  process.exitCode = 1;
} else if (!link) {
  console.log('There is no place yet where the owner tries the app, so nothing was asked. It gets its line in CLAUDE.md, "The link where the owner tries the app".');
} else if (!await arrives(link, commit)) {
  const why = 'The new version is not there after 15 minutes, and the one before still runs. Look at Render, under "Events" of the program: did the building or the start fail, or was the new version never begun? After going back one version, Render takes no new ones until that is switched on again: docs/reference/online.md.';
  console.error(why);
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=The new version is not where the owner tries the app::${why}`);
  process.exitCode = 1;
}
