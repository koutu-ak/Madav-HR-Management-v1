// The trial version on a computer of one's own: npm start -- trial. It is the same as at the hosting service, with a PostgreSQL of its own.
import path from 'node:path';
import { createInterface } from 'node:readline';
import { startTryingRecords } from '@madav-hr-management-v1/records';
import { TRIAL_ADDRESS } from '@madav-hr-management-v1/shared';
import { buildPage } from '@madav-hr-management-v1/web';
import { startServer, type RunningServer } from './server.ts';
import { readSettings } from './settings.ts';
import { whenStopped } from './stopping.ts';

const PORT = 3000;
// No secret: it opens made-up information, on this computer alone.
const PERSON = { name: 'trying', password: 'for-trying-only' };

export async function startTrial(folder: string): Promise<void> {
  console.log('The trial version of Madav HR starts. The first time takes longer.');
  const trying = await startTryingRecords(folder);
  let server: RunningServer | undefined;
  const close = async () => {
    await server?.close();
    await trying.stop();
  };
  try {
    const pageFolder = path.join(folder, 'page');
    await buildPage(pageFolder);
    const serve = (port: number) => startServer(readSettings({
      DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: String(port), PAGE_FOLDER: pageFolder,
      TRIAL: 'on', TRIAL_PEOPLE: `${PERSON.name}: ${PERSON.password}`,
    }), { log: false });
    // Where another program has the usual port, any free one does.
    server = await serve(PORT).catch(() => serve(0));
  } catch (fault) {
    await close();
    throw fault;
  }
  whenStopped(close);
  console.log(`\nThe trial version is running. Open this in your browser: ${server.address}
It asks for a name and a password. Name: ${PERSON.name}   Password: ${PERSON.password}
Who one can sign in as, and which day it is: ${server.address}${TRIAL_ADDRESS}\n
Type "away" and press Enter to take the records away, and "back" to bring them back. To stop it: Ctrl+C.\n`);
  let before = Promise.resolve();
  createInterface({ input: process.stdin }).on('line', (line) => {
    const word = line.trim();
    before = before.then(async () => {
      if (word === 'away') { await trying.away(); console.log('The records are away. Reload the page.'); }
      if (word === 'back') { await trying.back(); console.log('The records are back. The page finds them by itself.'); }
    }).catch(() => { console.log('That did not work.'); });
  });
}
