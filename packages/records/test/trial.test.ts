import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHANGES, readChanges, runChanges } from '../src/changes.ts';
import { stillAnswers, tryChanges } from '../src/trial.ts';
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
async function tried(more: Record<string, string>): Promise<string> {
  const ours = await databases.folder({ ...files, ...Object.fromEntries(Object.entries(more).map(([file, text]) => [`${at}/${file}`, text])) });
  return (await tryChanges(ours, main)).map(({ file, why }) => `${file}: ${why}`).join('\n');
}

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
  assert.match((await tryChanges(ours, main))[0]?.why ?? '', new RegExp(`main has ${first} under this number`));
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
