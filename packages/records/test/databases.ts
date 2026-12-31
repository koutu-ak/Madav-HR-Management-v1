// Empty records of their own for each test, in one PostgreSQL.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Client } from 'pg';
import { startTryingRecords } from '../src/index.ts';

export type Ask = <T = Record<string, unknown>>(sql: string) => Promise<T[]>;

export async function startDatabases() {
  const trying = await startTryingRecords();
  const folders: string[] = [];
  let count = 0;
  const at = (address: string): Ask => async <T>(sql: string) => {
    const client = new Client({ connectionString: address });
    await client.connect();
    try { return (await client.query(sql)).rows as T[]; } finally { await client.end(); }
  };
  return {
    /** Its address, and how to ask it directly. */
    async empty(): Promise<{ address: string; ask: Ask }> {
      count += 1;
      await at(trying.address)(`create database empty_${count}`);
      const address = Object.assign(new URL(trying.address), { pathname: `/empty_${count}` }).href;
      return { address, ask: at(address) };
    },
    /** A folder with these files, gone at the end. */
    async folder(files: Record<string, string>): Promise<string> {
      const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-changes-'));
      folders.push(folder);
      for (const [file, text] of Object.entries(files)) {
        await fs.mkdir(path.dirname(path.join(folder, file)), { recursive: true });
        await fs.writeFile(path.join(folder, file), text);
      }
      return folder;
    },
    async stop() {
      await trying.stop();
      for (const folder of folders) await fs.rm(folder, { recursive: true, force: true });
    },
  };
}
