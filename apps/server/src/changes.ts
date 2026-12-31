// Prints the list of changes to the records, and changes nothing: node apps/server/src/changes.ts
// It reads the records that the setting DATABASE_URL names.
import { openRecords } from '@madav-hr-management-v1/records';
import { changeList } from './change-list.ts';
import { readSettings } from './settings.ts';

try {
  // The other settings are for answering, which this program does not do.
  const { databaseUrl } = readSettings({ DATABASE_URL: process.env.DATABASE_URL, HOST: '-', PORT: '0', PAGE_FOLDER: '-' });
  const records = openRecords(databaseUrl, { onLost: () => undefined });
  try { console.log(await changeList(records)); } finally { await records.close(); }
} catch (fault) {
  console.error(`The list cannot be shown.\n${fault instanceof Error && fault.message ? fault.message : String(fault)}`);
  process.exit(1);
}
