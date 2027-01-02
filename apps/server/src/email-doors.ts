import type { Records } from '@madav-hr-management-v1/records';
import { answerTrialEmails, askTestEmail } from '@madav-hr-management-v1/rules';
import { letters, TRIAL_EMAILS, TRIAL_EMAILS_PATH } from '@madav-hr-management-v1/shared';
import { aMinute, noted, notThere, type App } from './answering.ts';
import { emailOf } from './emails.ts';
import type { Faults } from './faults.ts';

/** Made up, as everybody in the trial. */
const SOMEBODY = 'somebody@example.com';
const A_MINUTE = 30;

/**
 * The doors of the page for trial emails. It shows those of every company: in the trial the page takes the place of everybody's mailbox, also of who is not signed in.
 * So without the setting for trial emails these doors answer as if nothing were there.
 */
export function addEmailDoors(app: App, { records, faults, trial }: { records: Pick<Records, 'emails'>; faults: Faults; trial: boolean }): void {
  app.get(TRIAL_EMAILS_PATH, async (request, reply) => {
    if (!trial) return notThere(reply);
    const answer = await answerTrialEmails(records.emails, TRIAL_EMAILS, noted(faults, request, reply));
    return reply.code(answer.state === 'away' ? 503 : 200).header('cache-control', 'no-store').send(answer);
  });
  app.post(TRIAL_EMAILS_PATH, { bodyLimit: 1024, onRequest: aMinute(A_MINUTE) }, async (request, reply) => {
    if (!trial) return notThere(reply);
    const answer = await askTestEmail(() => records.emails.putFromUs(emailOf('test', SOMEBODY, letters.test(new Date()))), noted(faults, request, reply));
    return reply.code(answer.state === 'asked' ? 200 : 503).header('cache-control', 'no-store').send(answer);
  });
}
