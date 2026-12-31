import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readChanges } from '../src/changes.ts';
import { tryChanges } from '../src/try-changes.ts';

const main = fileURLToPath(new URL('../../../', import.meta.url));
const at = 'packages/records/src';

/** What the whole trial says of one change more, with this line more in the made-up information. */
async function tried(sql: string, line: string): Promise<string> {
  const ours = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-trial-'));
  try {
    await fs.cp(path.join(main, at), path.join(ours, at), { recursive: true });
    const number = String((await readChanges()).length + 1).padStart(4, '0');
    await fs.writeFile(path.join(ours, at, 'changes', `${number}-x.sql`), sql);
    await fs.appendFile(path.join(ours, at, 'made-up.sql'), `\n${line}\n`);
    return (await tryChanges(ours, main)).problems.map(({ file, why }) => `${file}: ${why}`).join('\n');
  } finally { await fs.rm(ours, { recursive: true, force: true }); }
}

test('the trial refuses a new table that does not say to which company it belongs, at the file that makes it', async () => {
  assert.match(await tried('create table trying_salary (pay numeric);', 'insert into trying_salary values (1);'), /^\d{4}-x\.sql: trying_salary: it does not say to which company it belongs[^\n]*$/);
});

test('the trial runs a change as the owner of the tables: one that would fill lines of the companies is red, and not passed by', async () => {
  const said = await tried("alter table company add column trying_note text; update company set trying_note = 'x' where trying_note is null;", "update company set trying_note = 'x';");
  assert.match(said, /^\d{4}-x\.sql: it did not run, and nothing of it is kept\. The role that runs it may not do that/m);
});
