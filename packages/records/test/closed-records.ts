// Records with the shape of the app and the two tables of docs/reference/companies.md, and two made-up companies in them.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { CHANGES, readChanges, runChanges, type Change } from '../src/changes.ts';
import { startTryingRecords, type KeptCompany } from '../src/index.ts';

/**
 * The tables as the page tells a later step to write them, made into a change of its own. They get other names here, such as "trying_place":
 * a step may bring a table that is called as the one on the page.
 */
export async function changeOfThePage(): Promise<Change> {
  const page = await fs.readFile(fileURLToPath(new URL('../../../docs/reference/companies.md', import.meta.url)), 'utf8');
  const [, written = ''] = /```sql\n([^]*?)```/.exec(page) ?? [];
  const sql = written.replace(/\b(place|team)\b/g, 'trying_$1');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-changes-'));
  try {
    await fs.cp(CHANGES, folder, { recursive: true });
    const number = String((await readChanges()).length + 1).padStart(4, '0');
    await fs.writeFile(path.join(folder, `${number}-place-and-team.sql`), sql);
    const change = (await readChanges(folder)).at(-1);
    if (!sql || !change) throw new Error('docs/reference/companies.md shows no table.');
    return change;
  } finally { await fs.rm(folder, { recursive: true, force: true }); }
}

export async function startClosedRecords() {
  const trying = await startTryingRecords();
  try {
    await runChanges(trying.shapeAddress, [...await readChanges(), await changeOfThePage()]);
    const [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
    // The same names in both, as it is in life. What one company alone has is told by its company's name.
    await trying.directly(`insert into trying_place (company, name) select c.id, n from company c, unnest(array['Office', 'Shop', c.name || ' at home']) n;
      insert into trying_team (company, name, trying_place) select p.company, 'Team ' || i || ' of ' || c.name, p.id from trying_place p join company c on c.id = p.company, generate_series(1, 100) i;
      analyze`);
    return {
      trying,
      a,
      b,
      /** Somebody whom no rule binds looks at the records, or does something to them, and everything is taken back afterwards. */
      async meanwhile<T>(sql: string, look: (client: Client) => Promise<T>): Promise<T> {
        const client = new Client({ connectionString: trying.address });
        await client.connect();
        try {
          await client.query('begin');
          await client.query(sql);
          return await look(client);
        } finally { await client.end(); }
      },
    };
  } catch (fault) {
    await trying.stop();
    throw fault;
  }
}
