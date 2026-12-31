import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHANGES, readChanges, runChanges } from '../src/changes.ts';
import { stillAnswers, tryChanges, type Trial } from '../src/try-changes.ts';
import { startDatabases } from './databases.ts';

// This checkout stands for main here. What is tried against it is a copy of its changes with something more.
const main = fileURLToPath(new URL('../../../', import.meta.url));
const at = 'packages/records/src';
let databases: Awaited<ReturnType<typeof startDatabases>>;
let files: Record<string, string>;
let next: string;

before(async () => {
  databases = await startDatabases();
  const changes = await readChanges();
  next = String(changes.length + 1).padStart(4, '0');
  files = { [`${at}/made-up.sql`]: await fs.readFile(path.join(main, at, 'made-up.sql'), 'utf8') };
  for (const { file } of changes) files[`${at}/changes/${file}`] = await fs.readFile(path.join(CHANGES, file), 'utf8');
});
after(() => databases?.stop());

/** Tries this checkout's changes with these files more, and gives back what the trial says of each file. */
async function tried(more: Record<string, string>, against = main): Promise<string> {
  const ours = await databases.folder({ ...files, ...Object.fromEntries(Object.entries(more).map(([file, text]) => [`${at}/${file}`, text])) });
  return saidOf(await tryChanges(ours, against));
}
const saidOf = ({ problems }: Trial) => problems.map(({ file, why }) => `${file}: ${why}`).join('\n');

test('what stands here passes: every change on empty records, and every table and column filled', async () => {
  assert.equal(await tried({}), '');
});

test('a change that deletes a filled field is red and says why', async () => {
  const said = await tried({ [`changes/${next}-words.sql`]: 'alter table greeting drop column words;' });
  assert.match(said, new RegExp(`^${next}-words\\.sql: it removes the column greeting\\.words, with everything that stands in it\\. It takes two safe goes`));
  assert.match(said, /the app that is on main does not work on with the new shape: it answers \/api\/greeting with 503/);
});

test('a field is added: red while nothing fills it, and passed when a made-up line does', async () => {
  const change = { [`changes/${next}-tone.sql`]: 'alter table greeting add column tone text;' };
  assert.match(await tried(change), /^made-up\.sql: nothing fills the column greeting\.tone/);
  assert.equal(await tried({ ...change, 'made-up.sql': `${files[`${at}/made-up.sql`]}\nupdate greeting set tone = 'warm';` }), '');
  assert.match(await tried({ ...change, [`changes/${next}-tone.sql`]: 'create table tone (name text);' }), /nothing fills the table tone/);
});

test('a change that fails is named, on empty records and on filled ones', async () => {
  assert.match(await tried({ [`changes/${next}-wrong.sql`]: 'create table wrong (id no_such_type);' }), new RegExp(`^${next}-wrong\\.sql: it did not run, and nothing of it is kept. type "no_such_type" does not exist`, 'm'));
  assert.match(await tried({ [`changes/${next}-tone.sql`]: 'alter table greeting add column tone text not null;', 'made-up.sql': "insert into greeting (words, tone) values ('Hello.', 'warm');" }), /tone\.sql: it did not run.*contains null values/);
});

test('a merged change that is edited, taken away or given another number is red', async () => {
  const [first = ''] = (await readChanges()).map(({ file }) => file);
  assert.match(await tried({ [`changes/${first}`]: 'create table other (id integer);' }), new RegExp(`^${first}: it is merged already and edited here`));
  const ours = await databases.folder({ [`${at}/changes/0001-other.sql`]: 'create table other (id integer);' });
  assert.match(saidOf(await tryChanges(ours, main)), new RegExp(`main has ${first} under this number`));
});

test('the app of main is asked before and after, and one that no longer answers is said', async () => {
  const { address, ask } = await databases.empty();
  await runChanges(address, await readChanges());
  await ask("insert into greeting (words) values ('Hello.')");
  assert.deepEqual(await stillAnswers(main, address, ['/api/greeting'], async () => { await ask('alter table greeting add column tone text'); }), []);
  const wrong = await stillAnswers(main, address, ['/api/greeting'], async () => { await ask('alter table greeting rename to welcome'); });
  assert.equal(wrong.length, 2);
  assert.match(wrong[0] ?? '', /does not work on with the new shape: it answers \/api\/greeting with 503/);
  assert.match(wrong[1] ?? '', /does not start again with the new shape/);
  assert.match((await stillAnswers(main, address, [], async () => undefined)).join(), /names no question/);
});

test('what the look finds, and a second go that is not begun, are red in the whole trial', async () => {
  const file = `${next}-tight.sql`;
  assert.match(await tried({ [`changes/${file}`]: 'alter table greeting alter column words type varchar(250);' }), new RegExp(`^${file}: it makes greeting\\.words "character varying\\(250\\)" where it was "text"`));
  assert.match(await tried({ [`changes/${file}`]: 'alter table greeting add column short varchar(250); update greeting set short = words;' }), new RegExp(`^${file}: it fills greeting\\.short, which is "character varying\\(250\\)", from other columns`, 'm'));
  const early = await tried({ [`changes/${file}`]: `-- second go: remove greeting.words, begun in ${next}\ncomment on table greeting is 'x';` });
  assert.match(early, new RegExp(`^${file}: it says that ${next} began this, and no change with that number is merged[^\n]*$`));
});

test('the two safe goes through the whole trial, and the made-up information gives the column up with the second', async () => {
  // A main that has the first go merged. Its app and its packages are the ones of this checkout.
  const at4 = (more: number) => String(Number(next) + more).padStart(4, '0');
  const fill = files[`${at}/made-up.sql`] ?? '';
  const merged = {
    [`${at}/changes/${next}-tone.sql`]: 'alter table greeting add column tone text;',
    [`${at}/changes/${at4(1)}-tone-goes.sql`]: "-- first go: remove greeting.tone\ncomment on column greeting.tone is 'Not used any more.';",
    [`${at}/made-up.sql`]: `${fill}\nupdate greeting set tone = 'warm';`,
  };
  const later = await databases.folder({ ...files, ...merged });
  for (const part of ['packages', 'apps']) await fs.cp(path.join(main, part), path.join(later, part), { recursive: true, force: false, filter: (from) => !/node_modules|walks/.test(path.relative(main, from)) });
  await fs.symlink(path.join(main, 'node_modules'), path.join(later, 'node_modules'));
  const here = Object.fromEntries(Object.entries(merged).map(([file, text]) => [file.slice(at.length + 1), text]));
  const second = { ...here, [`changes/${at4(2)}-tone-is-gone.sql`]: `-- second go: remove greeting.tone, begun in ${at4(1)}\nalter table greeting drop column tone;` };
  assert.equal(await tried({ ...second, 'made-up.sql': fill }, later), '');
  assert.match(await tried(second, later), /^made-up\.sql: it does not fit the records as they are now\. .*"tone"/);
});

test('the program is red or says what it tried, also when it is started through a link', async () => {
  const link = path.join(await databases.folder({ 'x.txt': '' }), 'link');
  await fs.symlink(main, link);
  const start = (...args: string[]) => {
    const { GITHUB_ACTIONS, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(link, at, 'trial.ts'), ...args], { encoding: 'utf8', env });
    return { status, said: stdout + stderr };
  };
  const good = start(link);
  assert.equal(good.status, 0, good.said);
  assert.match(good.said, /empty records: (\d+) of \1 changes ran\n.*filled records: .*\n.*the app of main: asked \/api\/greeting before, after/);
  for (const args of [[], [path.join(link, 'nowhere')], [link, await databases.folder({ [`${at}/changes/0001-x.sql`]: 'select' })]]) assert.equal(start(...args).status, 1);
  const none = await databases.folder({ 'x.txt': '' });
  await fs.mkdir(path.join(none, at, 'changes'), { recursive: true });
  assert.match(start(none, none).said, /no change here at all[^]*Not tried: empty records, filled records, the app of main/);
  assert.equal(start(none, none).status, 1);
});
