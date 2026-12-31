// The trial of the changes, before they can merge: node packages/records/src/trial.ts <a checkout of main, set up>
// GitHub runs it for every pull request (.github/workflows/records.yml). What it holds: docs/reference/records.md.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { ChangeFault, readChanges, runChanges, type Change } from './changes.ts';
import { emptyIn, lostSince, pictureOf } from './compare.ts';
import { allowedIn, readingOf } from './safe.ts';
import { startTryingRecords } from './trying.ts';

export interface Problem { file: string; why: string }

const HERE = 'packages/records/src';
const FILL = 'made-up.sql';

/** Tries what `ours` has and `main` has not. Both are folders with a checkout. No problem found: an empty list. */
export async function tryChanges(ours: string, main: string, say: (line: string) => void = () => undefined): Promise<Problem[]> {
  const problems: Problem[] = [];
  const add = (file: string) => (why: string) => { problems.push({ file, why }); };
  const failed = (fault: unknown) => {
    if (!(fault instanceof ChangeFault)) throw fault;
    add(fault.file)(fault.message.slice(fault.file.length + 2));
  };
  const theirs = existsSync(path.join(main, HERE, 'changes')) ? await readChanges(path.join(main, HERE, 'changes')) : [];
  let changes: Change[];
  try { changes = await readChanges(path.join(ours, HERE, 'changes')); } catch (fault) { failed(fault); return problems; }

  for (const merged of theirs) {
    const own = changes.find(({ number }) => number === merged.number);
    if (own?.file !== merged.file) add(own?.file ?? merged.file)(`main has ${merged.file} under this number, and it may have run already. Bring it back as it is there, and give what is new the next free number.`);
    else if (own.mark !== merged.mark) add(own.file)('it is merged already and edited here. Records that ran it would refuse the app. Take the edit back, and write what is new as a change of its own.');
  }
  if (problems.length) return problems;

  const fresh = changes.slice(theirs.length);
  say(fresh.length ? `New here: ${fresh.map(({ file }) => file).join(', ')}` : 'No change is new here.');
  const allowed = new Map(fresh.map((change) => {
    const found = allowedIn(change, theirs);
    [...found.wrong, ...readingOf(change, found.allowed)].forEach(add(change.file));
    return [change, found.allowed];
  }));

  const trying = await startTryingRecords();
  const inside = async <T>(address: string, work: (client: Client) => Promise<T>) => {
    const client = new Client({ connectionString: address });
    await client.connect();
    try { return await work(client); } finally { await client.end(); }
  };
  const empty = async (name: string) => {
    await inside(trying.address, (client) => client.query(`create database ${name}`));
    return Object.assign(new URL(trying.address), { pathname: `/${name}` }).href;
  };
  try {
    say('Every change on empty records, and then the made-up information of this version.');
    const first = await empty('first');
    try {
      await runChanges(first, changes);
      const fill = await fs.readFile(path.join(ours, HERE, FILL), 'utf8');
      const left = await inside(first, async (client) => {
        await client.query(fill);
        return emptyIn(await pictureOf(client));
      }).catch((fault: unknown) => { add(FILL)(`it does not fit the records as they are now. ${String(fault)}`); return []; });
      for (const what of left) add(FILL)(`nothing fills ${what}, so the trial could not see it being lost. Add a made-up line.`);
    } catch (fault) { failed(fault); }

    say('The new changes on records that the version on main has shaped and filled, while its app runs.');
    const filled = await empty('filled');
    await shapeByMain(main, filled);
    // The version before step 57 had no made-up information of its own.
    const fill = await fs.readFile(path.join(existsSync(path.join(main, HERE, FILL)) ? main : ours, HERE, FILL), 'utf8');
    await inside(filled, (client) => client.query(fill));
    const questions = [...fill.matchAll(/^-- ask: (\S+)$/gm)].map(([, question = '']) => question);
    const answers = await stillAnswers(main, filled, questions, async () => {
      for (const change of fresh) {
        const before = await inside(filled, pictureOf);
        try { await runChanges(filled, changes.slice(0, change.number)); } catch (fault) { failed(fault); return; }
        (await inside(filled, (client) => lostSince(before, client, allowed.get(change) ?? { remove: new Set(), rule: new Set() }))).forEach(add(change.file));
      }
    });
    answers.forEach(add(fresh.at(-1)?.file ?? FILL));
  } finally {
    await trying.stop();
  }
  // Reading the text and looking at the records often find the same.
  return problems.filter(({ file, why }, i) => problems.findIndex((one) => one.file === file && one.why === why) === i);
}

/** The version on main gives the records their shape itself, as it does wherever it runs. */
async function shapeByMain(main: string, address: string): Promise<void> {
  const { openRecords } = await import(pathToFileURL(path.join(main, HERE, 'index.ts')).href) as typeof import('./index.ts');
  const records = openRecords(address, { onLost: () => undefined });
  try { await records.shape(); } finally { await records.close(); }
}

/**
 * Asks the app of main before, asks it again after, and once more after it was started anew, as when the version before is brought back.
 * What it answers has to be the same each time. While an update is under way, this app is the one people use.
 */
export async function stillAnswers(main: string, address: string, questions: string[], change: () => Promise<void>): Promise<string[]> {
  const page = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(page, 'index.html'), '<p>The page.</p>');
  const wrong: string[] = [];
  let app = await startApp(main, address, page);
  try {
    const ask = async (question: string) => {
      const response = await fetch(`${app.address}${question}`);
      return `${response.status} ${await response.text()}`;
    };
    const before = await Promise.all(questions.map(ask));
    before.forEach((answer, i) => { if (!answer.startsWith('200 ')) wrong.push(`the app of main does not answer ${questions[i]} from the made-up information: ${answer}`); });
    if (!questions.length) wrong.push('the made-up information names no question for the app ("-- ask: /api/…"), so nothing shows that it still answers.');
    const compare = async (when: string) => {
      const after = await Promise.all(questions.map(ask));
      after.forEach((answer, i) => { if (answer !== before[i]) wrong.push(`the app that is on main ${when}: it answers ${questions[i]} with ${answer}, and before it was ${before[i]}. A new version works with the old app for a while, so that an update never stops anybody.`); });
    };
    await change();
    await compare('does not work on with the new shape');
    await app.stop();
    app = await startApp(main, address, page);
    await compare('does not start again with the new shape');
  } finally {
    await app.stop();
    await fs.rm(page, { recursive: true, force: true });
  }
  return wrong;
}

async function startApp(main: string, records: string, page: string): Promise<{ address: string; stop(): Promise<void> }> {
  const app = spawn(process.execPath, [path.join(main, 'apps/server/src/main.ts')], { env: { ...process.env, DATABASE_URL: records, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: page } });
  let said = '';
  app.stdout.on('data', (part) => { said += part; });
  app.stderr.on('data', (part) => { said += part; });
  const ended = new Promise<void>((resolve) => { app.once('close', () => resolve()); });
  for (let i = 0; i < 300 && app.exitCode === null; i += 1) {
    const address = /listening at (http:[^"\s]+)/.exec(said)?.[1];
    if (address) return { address, async stop() { app.kill('SIGTERM'); await ended; } };
    await wait(100);
  }
  app.kill('SIGKILL');
  throw new Error(`The app in ${main} did not start.\n${said}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [main, ours = fileURLToPath(new URL('../../../', import.meta.url))] = process.argv.slice(2);
  if (!main || !existsSync(path.join(main, HERE))) {
    console.error('Name a folder with a checkout of main: node packages/records/src/trial.ts ../main');
    process.exit(1);
  }
  const problems = await tryChanges(path.resolve(ours), path.resolve(main), console.log);
  for (const { file, why } of problems) {
    console.error(`\n${file}: ${why}`);
    // GitHub shows this line on the pull request itself, at the file.
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${HERE}/${file === FILL ? '' : 'changes/'}${file},title=This change to the records is refused::${why.replaceAll('%', '%25').replaceAll('\n', '%0A')}`);
  }
  if (problems.length) process.exit(1);
  console.log('Nothing is lost, and the app of main still answers.');
}
