// The app for trying: npm start. It brings its own PostgreSQL with made-up information, builds the page and starts the server.
// What stands in the records is kept in the folder .trying, which git ignores. Another folder can be named behind the command.
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { openRecords, startTryingRecords, type KeptCompany, type Records } from '@madav-hr-management-v1/records';
import { COMPANY_ADDRESS, isEmailAddress, letters, LOG_ADDRESS, TRIAL_EMAILS_ADDRESS, type LogPerson } from '@madav-hr-management-v1/shared';
import { buildPage } from '@madav-hr-management-v1/web';
import { changeList } from './change-list.ts';
import { emailOf } from './emails.ts';
import { startServer, type RunningServer } from './server.ts';
import { readSettings } from './settings.ts';
import { whenStopped } from './stopping.ts';

const PORT = 3000;
const FIRST_GREETING = 'Welcome to Madav HR.';
const HELP = `While it runs, type one of these here and press Enter:
  greeting Good morning.       puts another greeting into the records
  company Seven Kites Travel   as if somebody of that company had signed in
  company                      as if nobody had. So it begins
  person Bo Example            as if this other person of the same company had signed in
  check                        looks whether every line of that company's log is as it was written
  forge                        tries to change a line of that log from outside, and looks whether it is found
  away                         takes the records away
  back                         brings them back
  email nobody@example.com     asks for a test email to this address. In the trial nobody lives under the name "nobody"
  emails off                   switches the sending of emails off. What is asked for waits
  emails on                    switches it on again
  changes                      lists the changes to the records, and when each ran
To stop it: Ctrl+C.`;

/** Made-up people, two of each company, in the order of the companies. The first one signs in with the company. */
const PEOPLE = ['Amina', 'Bo', 'Chen', 'Dita'].map((name, i): LogPerson => ({ id: `20000000-0000-4000-8000-00000000000${i + 1}`, name: `${name} Example` }));

/** The address of a made-up person. The first one of each company is its owner. */
const addressOf = ({ name }: LogPerson) => `${name.split(' ')[0]?.toLowerCase()}@example.com`;

const folder = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../../../.trying', import.meta.url)));

async function start(): Promise<void> {
  console.log('Madav HR starts, for trying. The first time takes longer.');
  const trying = await startTryingRecords(folder);
  // What is typed here is not the app's to do, so it goes to the records with the role that owns them.
  const records = openRecords(trying.shapeAddress, { onLost: () => undefined });
  /** The company of whoever opens the app, chosen here because there is no sign-in yet. */
  let chosen: KeptCompany | undefined;
  let person: LogPerson | undefined;
  let companies: KeptCompany[] = [];
  /** What the app itself would do is asked with the app's own role. */
  const app: Records = openRecords(trying.appAddress, { onLost: () => undefined });
  let server: RunningServer | undefined;
  const close = async () => {
    await server?.close();
    await records.close();
    await app.close();
    await trying.stop();
  };
  const peopleOf = (company: KeptCompany) => { const i = companies.indexOf(company) * 2; return PEOPLE.slice(i, i + 2); };
  const ownerOf = (company: KeptCompany) => { const [owner] = peopleOf(company); return owner && addressOf(owner); };
  try {
    await records.shape();
    await records.addFirstGreeting(FIRST_GREETING);
    companies = await trying.companies();
    const pageFolder = path.join(folder, 'page');
    await buildPage(pageFolder);
    const serve = (port: number) => startServer(readSettings({
      DATABASE_URL: trying.appAddress, SHAPE_DATABASE_URL: trying.shapeAddress, HOST: '127.0.0.1', PORT: String(port), PAGE_FOLDER: pageFolder, WATCH_PAGE: 'on', LOG_PAGE: 'on', EMAIL_WAY: 'trial', ALARM_EMAIL: 'alarms@example.com',
    }), { log: false, companyOf: () => chosen?.id, personOf: () => person, ownerOf: () => chosen && ownerOf(chosen) });
    // Where another program has the usual port, any free one does.
    server = await serve(PORT).catch(() => serve(0));
  } catch (fault) {
    await close();
    throw fault;
  }
  whenStopped(close);
  const running = server;
  const { address } = running;
  const pages = () => companies.map(({ id, name }) => `  ${name}: ${address}${COMPANY_ADDRESS}/${id}`).join('\n');
  console.log(`\nMadav HR is running. Open this in your browser: ${address}\nThe page for us, with the faults: ${address}/watch
The log of who did what: ${address}${LOG_ADDRESS}. It is there as soon as you are somebody of a company.
The trial emails, none of which goes to anybody: ${address}${TRIAL_EMAILS_ADDRESS}\n
Two made-up companies are in it, each with a page of its own. Nobody is signed in, so neither page exists yet:\n${pages()}\n\n${HELP}\n`);

  /** Stands in for signing in. When its line cannot be written, nobody is signed in by it. */
  const signIn = async (company: KeptCompany, who: LogPerson) => {
    await app.of(company.id).signedIn(who);
    chosen = company;
    person = who;
    return `Your name there is ${who.name}. That you signed in stands in the log now: ${address}${LOG_ADDRESS}`;
  };
  const stands = async (company: KeptCompany) => {
    const { broken, lines } = await app.of(company.id).checkLog();
    return broken === undefined ? `The log of ${company.name} is whole. Every line is as it was written: ${lines}.` : `The log of ${company.name} is not whole: ${broken === 'keep' ? 'how long it is kept was changed by hand.' : `line ${broken} was changed, or lines are missing there.`}`;
  };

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
        const [first] = found ? peopleOf(found) : [];
        const signedIn = found && first ? await signIn(found, first) : '';
        if (!found) chosen = person = undefined;
        return `${found ? `You are somebody of ${found.name} now. ${signedIn}\nIts page is there, and no other company's:` : 'Nobody is signed in now. No page of a company exists:'}\n${pages()}`;
      }
      if (['person', 'check', 'forge'].includes(word)) {
        if (!chosen) return 'Nobody is signed in. Type "company Seven Kites Travel" first.';
        if (word === 'check') return stands(chosen);
        if (word === 'person') {
          const found = peopleOf(chosen).find(({ name }) => name.toLowerCase() === rest.toLowerCase());
          return found ? signIn(chosen, found) : `There is nobody of that name in ${chosen.name}. There are: ${peopleOf(chosen).map(({ name }) => name).join(', ')}.`;
        }
        const forged = await trying.forgeLog(chosen.id);
        if (!forged) return 'There is no line in the log yet.';
        const found = await stands(chosen).finally(forged.back);
        return `Line ${forged.line} was to be changed from outside.\nThe app itself is refused: ${forged.refused[0]}\nThe owner of the tables is refused: ${forged.refused[1]}
The one with every power over PostgreSQL took the guard away and changed it. The check then said:\n  ${found}\nIt is put back as it was. ${await stands(chosen)}`;
      }
      if (word === 'email') {
        if (!isEmailAddress(rest)) return 'That is no address. Type "email nobody@example.com".';
        if (!trying.pid()) return 'The records are away. Type "back" first.';
        await app.emails.putFromUs(emailOf('test', rest, letters.test(new Date())));
        return `A test email to ${rest} is asked for: ${address}${TRIAL_EMAILS_ADDRESS}`;
      }
      if (word === 'emails' && ['on', 'off'].includes(rest)) {
        running.sending(rest === 'on');
        return rest === 'on' ? 'Emails are sent again. What waited goes out now.' : 'Emails are not sent now. What is asked for waits on the list.';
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
