// The app for trying: npm start. It brings its own PostgreSQL with made-up information, builds the page and starts the server.
// What stands in the records is kept in the folder .trying, which git ignores. Another folder can be named behind the command.
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { openRecords, startTryingRecords, type KeptCompany } from '@madav-hr-management-v1/records';
import { COMPANY_ADDRESS } from '@madav-hr-management-v1/shared';
import { buildPage } from '@madav-hr-management-v1/web';
import { changeList } from './change-list.ts';
import { startServer, type RunningServer } from './server.ts';
import { readSettings } from './settings.ts';
import { whenStopped } from './stopping.ts';

const PORT = 3000;
const FIRST_GREETING = 'Welcome to Madav HR.';
const HELP = `While it runs, type one of these here and press Enter:
  greeting Good morning.       puts another greeting into the records
  company Seven Kites Travel   as if somebody of that company had signed in
  company                      as if nobody had. So it begins
  away                         takes the records away
  back                         brings them back
  changes                      lists the changes to the records, and when each ran
To stop it: Ctrl+C.`;

const folder = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../../../.trying', import.meta.url)));

async function start(): Promise<void> {
  console.log('Madav HR starts, for trying. The first time takes longer.');
  const trying = await startTryingRecords(folder);
  // What is typed here is not the app's to do, so it goes to the records with the role that owns them.
  const records = openRecords(trying.shapeAddress, { onLost: () => undefined });
  /** The company of whoever opens the app, chosen here because there is no sign-in yet. */
  let chosen: KeptCompany | undefined;
  let companies: KeptCompany[] = [];
  let server: RunningServer | undefined;
  const close = async () => {
    await server?.close();
    await records.close();
    await trying.stop();
  };
  try {
    await records.shape();
    await records.addFirstGreeting(FIRST_GREETING);
    companies = await trying.companies();
    const pageFolder = path.join(folder, 'page');
    await buildPage(pageFolder);
    const serve = (port: number) => startServer(readSettings({
      DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: String(port), PAGE_FOLDER: pageFolder, WATCH_PAGE: 'on',
    }), { log: false, companyOf: () => chosen?.id });
    // Where another program has the usual port, any free one does.
    server = await serve(PORT).catch(() => serve(0));
  } catch (fault) {
    await close();
    throw fault;
  }
  whenStopped(close);
  const { address } = server;
  const pages = () => companies.map(({ id, name }) => `  ${name}: ${address}${COMPANY_ADDRESS}/${id}`).join('\n');
  console.log(`\nMadav HR is running. Open this in your browser: ${address}\nThe page for us, with the faults: ${address}/watch\n
Two made-up companies are in it, each with a page of its own. Nobody is signed in, so neither page exists yet:\n${pages()}\n\n${HELP}\n`);

  const typed = createInterface({ input: process.stdin });
  let before = Promise.resolve();
  typed.on('line', (line) => {
    const [, word = '', rest = ''] = /^\s*(\S*)\s*(.*?)\s*$/.exec(line) ?? [];
    const act = async (): Promise<string> => {
      if (word === 'greeting' && rest && !trying.pid()) return 'The records are away. Type "back" first.';
      if (word === 'greeting' && rest) { await records.changeGreeting(rest); return 'The greeting is changed. Reload the page.'; }
      if (word === 'changes' && !trying.pid()) return 'The records are away. Type "back" first.';
      if (word === 'changes') return changeList(records);
      if (word === 'company') {
        const found = companies.find(({ name }) => name.toLowerCase() === rest.toLowerCase());
        if (rest && !found) return `There is no company "${rest}" here. There are: ${companies.map(({ name }) => name).join(', ')}.`;
        chosen = found;
        return `${found ? `You are somebody of ${found.name} now. Its page is there, and no other company's:` : 'Nobody is signed in now. No page of a company exists:'}\n${pages()}`;
      }
      if (word === 'away') { await trying.away(); return 'The records are away. Reload the page.'; }
      if (word === 'back') { await trying.back(); return 'The records are back. The page finds them by itself.'; }
      return HELP;
    };
    // One after the other, also when several lines come at once.
    if (word) before = before.then(act).then(console.log, (fault: unknown) => console.log(`That did not work: ${fault instanceof Error ? fault.message : String(fault)}`));
  });
}

start().catch((fault: unknown) => {
  console.error(`Madav HR did not start.\n${fault instanceof Error ? fault.message : String(fault)}`);
  process.exit(1);
});
