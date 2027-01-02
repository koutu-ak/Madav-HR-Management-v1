import { isLogKind, LOG_LINES, logKinds, type EmailContent, type KindOfAct, type LogAnswer, type LogFields, type LogKeep, type LogKeepAnswer, type LogKind, type LogNames, type LogPerson, type LogSearch } from '@madav-hr-management-v1/shared';

interface Change { months: number; before: number; from: Date }
interface Keep { months: number; next?: { months: number; from: Date } }

/** An email that is ready to go on the list. */
interface Email { kind: string; to: string; content: EmailContent }

/** What the rules need from the records of the company the person belongs to. */
export interface LogOfOne {
  readLog(question: LogSearch & { most: number }): Promise<{ number: number; at: Date; kind: string; who?: string; forWhom?: string; fields: LogFields; names?: LogNames }[]>;
  readLogKeep(): Promise<Keep>;
  changeLogKeep(who: LogPerson, months: number, tell?: (change: Change) => Email | undefined): Promise<Keep>;
}

/** The names of what they point to go to the page, and the keys do not. */
const withoutKeys = (kind: LogKind, fields: LogFields): LogFields => { const forms: KindOfAct['fields'] = logKinds[kind].fields; return Object.fromEntries(Object.entries(fields).filter(([name]) => forms[name]?.points === undefined)); };

const told = ({ months, next }: Keep): LogKeep => ({ months, ...(next && { next: { months: next.months, from: next.from.toISOString() } }) });

/**
 * Decides what the page of the log shows: the lines that were searched for, the newest first and a part at a time, and how long they are kept.
 * `own` is not there while nobody may see it. Undefined means: nothing is there.
 */
export async function answerLog(own: LogOfOne | undefined, search: LogSearch, broken: number | 'keep' | undefined, report: (fault: unknown) => void): Promise<LogAnswer | undefined> {
  if (!own) return undefined;
  try {
    const keep = await own.readLogKeep();
    // One more than is shown says whether there are older ones.
    const found = await own.readLog({ ...search, most: LOG_LINES + 1 });
    return {
      state: 'log',
      // Field by field: no key leaves the server. What a newer version has written is shown as a line all the same.
      lines: found.slice(0, LOG_LINES).map(({ number, at, kind, who, forWhom, fields, names }) => ({
        number, at: at.toISOString(), kind: isLogKind(kind) ? kind : 'unknown', ...(who !== undefined && { who }), ...(forWhom !== undefined && { forWhom }), fields: isLogKind(kind) ? withoutKeys(kind, fields) : {}, ...(isLogKind(kind) && names && { names }),
      })),
      more: found.length > LOG_LINES,
      keep: told(keep),
      ...(broken !== undefined && { broken }),
    };
  } catch (fault) {
    report(fault);
    return { state: 'away' };
  }
}

/**
 * Changes how long the log is kept. When it does not go well, nothing of it was done, and the person is told to try again.
 * When it gets shorter than what holds, the owner of the company hears of it by the email that `tell` makes: otherwise somebody could quietly let old lines go.
 * `maybe` says of a fault that it may have been done all the same. Then nobody claims either, and the page asks what holds.
 */
export async function changeLogKeep(own: LogOfOne | undefined, who: LogPerson | undefined, months: number, report: (fault: unknown) => void, maybe: (fault: unknown) => boolean = () => false, tell?: (change: Change) => Email): Promise<LogKeepAnswer | undefined> {
  if (!own || !who) return undefined;
  try { return { state: 'changed', keep: told(await own.changeLogKeep(who, months, (change) => (change.months < change.before ? tell?.(change) : undefined))) }; } catch (fault) {
    report(fault);
    return { state: maybe(fault) ? 'unknown' : 'not-done' };
  }
}
