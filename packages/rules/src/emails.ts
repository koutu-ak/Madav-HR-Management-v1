import { createHash } from 'node:crypto';
import { isEmailKind, emailStates, type EmailContent, type EmailState, type TestEmailAnswer, type TrialEmailsAnswer } from '@madav-hr-management-v1/shared';

interface Email { id: string; company?: string; kind: string; to: string; content?: EmailContent; asked: Date; state: string; ended?: Date }

/** What the rules need from the records for the page of trial emails. */
export interface TrialEmailRecords {
  newest(most: number): Promise<{ emails: Email[]; waiting: number }>;
}

/** One that only a newer version of the app knows is over, and that is all this one can say. */
const stateOf = (state: string, ended: boolean): EmailState => emailStates.find((one) => one === state) ?? (ended ? 'in-doubt' : 'waiting');

/** Decides what the page for trial emails shows: the newest, and how many wait. */
export async function answerTrialEmails(records: TrialEmailRecords, most: number, report: (fault: unknown) => void): Promise<TrialEmailsAnswer> {
  try {
    const { emails, waiting } = await records.newest(most);
    return {
      state: 'emails',
      emails: emails.map(({ id, company = '', kind, to, content, asked, state, ended }) => ({
        mark: createHash('sha256').update(`${company} ${id}`).digest('hex').slice(0, 16), kind: isEmailKind(kind) ? kind : 'unknown', to, state: stateOf(state, ended !== undefined), asked: asked.toISOString(), ...(ended && { ended: ended.toISOString() }), ...(content && { content }),
      })),
      waiting,
    };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}

/** Puts a test email on the list. When no answer comes from the records it may stand there all the same, so nobody says that it does not. */
export async function askTestEmail(put: () => Promise<void>, report: (fault: unknown) => void): Promise<TestEmailAnswer> {
  try { await put(); return { state: 'asked' }; } catch (fault) {
    report(fault);
    return { state: 'unknown' };
  }
}
