import type { Records } from '@madav-hr-management-v1/records';

const time = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'medium', timeZone: 'UTC' });

/** The list of changes as a person reads it: number, name, and when each ran. */
export async function changeList(records: Pick<Records, 'changes'>): Promise<string> {
  const changes = await records.changes();
  const width = Math.max(...changes.map(({ name }) => name.length));
  return ['The changes to the records:', ...changes.map(({ number, name, ran, known }) => [
    ` ${String(number).padStart(4, '0')}`,
    name.padEnd(width),
    ran ? `ran on ${time.format(ran)} UTC${known ? '' : ', by a newer version of the app'}` : 'has not run yet',
  ].join('  '))].join('\n');
}
