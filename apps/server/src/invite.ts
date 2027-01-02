// Invites a company to the real app, or takes an invitation back. It is run by hand, by us: docs/reference/setting-up.md, "Inviting a company".
//   node apps/server/src/invite.ts somebody@example.com https://app.example.com
//   node apps/server/src/invite.ts back "https://app.example.com/set-up#…"
// It needs SHAPE_DATABASE_URL, the address of the records for the role that owns the tables. No door of the app does the same.
import { openInvitations } from '@madav-hr-management-v1/records';
import { invitedAddressOf } from '@madav-hr-management-v1/shared';
import { invite, takeBack } from './inviting.ts';

const USE = 'Name an address and where the app is: node apps/server/src/invite.ts somebody@example.com https://app.example.com\nOr take one back: node apps/server/src/invite.ts back "<its link>"';
const isApp = (app: string) => URL.canParse(app) && (new URL(app).protocol === 'https:' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(app));

async function run([first = '', second = '']: string[]): Promise<string> {
  const owner = process.env.SHAPE_DATABASE_URL?.trim();
  if (!owner) throw new Error('The setting SHAPE_DATABASE_URL is missing. It is the address of the records for the role that owns the tables.');
  const invitations = openInvitations(owner);
  if (first === 'back') {
    const done = await takeBack(invitations, second);
    if (done === undefined) throw new Error(`This is no link of an invitation.\n${USE}`);
    return done ? 'The invitation is taken back. Its link opens nothing any more.' : 'There was nothing to take back: it is over already, was used, or never was.';
  }
  const address = invitedAddressOf({ address: first });
  if (address === undefined || !isApp(second)) throw new Error(USE);
  const { link, until } = await invite(invitations, address, second);
  return `${address} is invited, until ${until.toISOString().slice(0, 10)}. The email is on the list, and goes out where the app has a way of sending.
The link, for this person alone. It is shown this one time, and is needed to take the invitation back:\n${link}`;
}

run(process.argv.slice(2)).then(console.log, (fault: unknown) => {
  // What PostgreSQL says can repeat a value, so only its code is shown.
  const code = (fault as { code?: unknown } | null)?.code;
  console.error(code !== undefined ? `The records did not do it (${String(code)}). Nothing was kept.` : fault instanceof Error ? fault.message : 'That did not work.');
  process.exitCode = 1;
});
