// The trial of the changes, before they can merge: node packages/records/src/trial.ts <a checkout of main, set up>
// GitHub runs it for every pull request (.github/workflows/records.yml). What it holds: docs/reference/records.md.
// This file is a program alone: whoever starts it, through whatever path, gets a trial or a fault, never silence.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILL, HERE, PARTS, tryChanges } from './try-changes.ts';

const [main, ours = fileURLToPath(new URL('../../../', import.meta.url))] = process.argv.slice(2);
process.exitCode = 1;   // until everything was tried and nothing was found
if (!main || !existsSync(path.join(main, HERE))) {
  console.error('Nothing was tried. Name a folder with a checkout of main: node packages/records/src/trial.ts ../main');
} else {
  const { problems, tried } = await tryChanges(path.resolve(ours), path.resolve(main));
  console.log(`Tried:\n${tried.map((what) => `  ${what}`).join('\n') || '  nothing'}`);
  for (const { file, why } of problems) {
    console.error(`\n${file}: ${why}`);
    // GitHub shows this line on the pull request itself, at the file.
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${HERE}/${file === FILL ? '' : 'changes/'}${file},title=This change to the records is refused::${why.replaceAll('%', '%25').replaceAll('\n', '%0A')}`);
  }
  const left = PARTS.filter((part) => !tried.some((what) => what.startsWith(`${part}: `)));
  if (left.length) console.error(`\nNot tried: ${left.join(', ')}.`);
  else if (!problems.length) {
    console.log('Nothing is lost, and the app of main still answers.');
    process.exitCode = 0;
  }
}
