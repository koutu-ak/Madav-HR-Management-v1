// What the trial of the changes does (src/trial.ts starts it). What it holds: docs/reference/records.md.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { ChangeFault, readChanges, runChanges, type Change } from './changes.ts';
import { openings } from './closed.ts';
import { APP_ROLE } from './companies.ts';
import { emptyIn, lostSince, pictureOf } from './compare.ts';
import { allowedIn, fillsOf, readingOf } from './safe.ts';
import { asRole, SHAPE_ROLE, startTryingRecords } from './trying.ts';

export interface Problem { file: string; why: string }
/** What was found, and what was really tried. Only both together say that a change is right. */
export interface Trial { problems: Problem[]; tried: string[] }

/** The parts of the trial. Each of them has to have been tried. */
export const PARTS = ['empty records', 'filled records', 'the app of main'] as const;

export const HERE = 'packages/records/src';
export const FILL = 'made-up.sql';

/** Tries what `ours` has and `main` has not. Both are folders with a checkout. */
export async function tryChanges(ours: string, main: string): Promise<Trial> {
  const problems: Problem[] = [];
  const tried: string[] = [];
  const did = (part: typeof PARTS[number], what: string) => { tried.push(`${part}: ${what}`); };
  const add = (file: string) => (why: string) => { problems.push({ file, why }); };
  const failed = (fault: unknown) => {
    if (!(fault instanceof ChangeFault)) throw fault;
    add(fault.file)(fault.message.slice(fault.file.length + 2));
  };
  const theirs = existsSync(path.join(main, HERE, 'changes')) ? await readChanges(path.join(main, HERE, 'changes')) : [];
  let changes: Change[];
  try { changes = await readChanges(path.join(ours, HERE, 'changes')); } catch (fault) { failed(fault); return { problems, tried }; }

  for (const merged of theirs) {
    const own = changes.find(({ number }) => number === merged.number);
    if (own?.file !== merged.file) add(own?.file ?? merged.file)(`main has ${merged.file} under this number, and it may have run already. Bring it back as it is there, and give what is new the next free number.`);
    else if (own.mark !== merged.mark) add(own.file)('it is merged already and edited here. Records that ran it would refuse the app. Take the edit back, and write what is new as a change of its own.');
  }
  if (!changes.length) add('changes')('there is no change here at all, so nothing was tried.');
  if (problems.length) return { problems, tried };

  const fresh = changes.slice(theirs.length);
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
  // The changes run with the role that owns the tables, as they do for real. What stands there is looked at by one who sees every company.
  const empty = async (name: string) => {
    await inside(trying.address, (client) => client.query(`create database ${name} owner ${SHAPE_ROLE}`));
    const all = Object.assign(new URL(trying.address), { pathname: `/${name}` }).href;
    return { all, shape: asRole(all, SHAPE_ROLE) };
  };
  try {
    // Every change on empty records, and then the made-up information of this version.
    const first = await empty('first');
    try {
      const ran = await runChanges(first.shape, changes);
      did('empty records', `${ran.length} of ${changes.length} changes ran`);
      const fill = await fs.readFile(path.join(ours, HERE, FILL), 'utf8');
      const left = await inside(first.all, async (client) => {
        await client.query(fill);
        return emptyIn(await pictureOf(client));
      }).catch((fault: unknown) => { add(FILL)(`it does not fit the records as they are now. ${String(fault)}`); return []; });
      for (const what of left) add(FILL)(`nothing fills ${what}, so the trial could not see it being lost. Add a made-up line.`);
      (await inside(first.all, openings)).forEach(add(changes.at(-1)?.file ?? FILL));
    } catch (fault) { failed(fault); }

    // The new changes on records that the version on main has shaped and filled, while its app runs.
    const filled = await empty('filled');
    await shapeByMain(main, filled.shape);
    // The version before step 57 had no made-up information of its own.
    const fill = await fs.readFile(path.join(existsSync(path.join(main, HERE, FILL)) ? main : ours, HERE, FILL), 'utf8');
    await inside(filled.all, (client) => client.query(fill));
    const questions = [...fill.matchAll(/^-- ask: (\S+)$/gm)].map(([, question = '']) => question);
    const ran: string[] = [];
    const answers = await stillAnswers(main, filled.shape, questions, async () => {
      for (const change of fresh) {
        const before = await inside(filled.all, pictureOf);
        try { ran.push(...(await runChanges(filled.shape, changes.slice(0, change.number))).map(({ file }) => file)); } catch (fault) { failed(fault); return; }
        (await inside(filled.all, (client) => lostSince(before, client, allowed.get(change) ?? { remove: new Set(), rule: new Set() }, fillsOf(change)))).forEach(add(change.file));
      }
    });
    did('filled records', fresh.length ? `new here, run and compared: ${ran.join(', ') || 'none'}` : 'no change is new here');
    did('the app of main', `asked ${questions.join(', ') || 'nothing'} before, after, and after a new start`);
    answers.forEach(add(fresh.at(-1)?.file ?? FILL));
  } finally {
    await trying.stop();
  }
  // Reading the text and looking at the records often find the same.
  return { problems: problems.filter(({ file, why }, i) => problems.findIndex((one) => one.file === file && one.why === why) === i), tried };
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
  // The version before step 4 asked with the role that changes the shape, and knew one address alone.
  const two = (await fs.readFile(path.join(main, 'apps/server/src/settings.ts'), 'utf8')).includes('SHAPE_DATABASE_URL');
  const addresses = { DATABASE_URL: two ? asRole(records, APP_ROLE) : records, SHAPE_DATABASE_URL: records };
  const app = spawn(process.execPath, [path.join(main, 'apps/server/src/main.ts')], { env: { ...process.env, ...addresses, HOST: '127.0.0.1', PORT: '0', PAGE_FOLDER: page } });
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
