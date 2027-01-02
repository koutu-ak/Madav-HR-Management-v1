// What is answered while somebody sets up a company, and afterwards about its settings and the list of what comes next: docs/reference/setting-up.md.
import {
  nextThings, setUpQuestions, type ChangedAnswer, type InvitationAnswer, type LogPerson, type NextAnswer, type NextThing, type SameName, type SettingsAnswer, type SettingSent, type SettingsOfCompany, type SetUpAnswer, type SetUpAnswers, type SetUpSent,
} from '@madav-hr-management-v1/shared';
import { followsFrom, isKnownCurrency, isKnownForm, isKnownZone } from './countries.ts';

type Report = (fault: unknown) => void;
type Follows = NonNullable<ReturnType<typeof followsFrom>>;

/** What the rules need from the records while there is no company yet. `Session`: the mark of a sign-in. */
export interface SetUpOfOne<Session> {
  look(invitation: Session, session?: Session): Promise<{ state: 'holds'; address: string } | { state: 'yours' | 'used' } | undefined>;
  read(session: Session): Promise<{ address: string; answers: SetUpAnswers } | undefined>;
  answer(session: Session, answers: SetUpAnswers): Promise<{ address: string; answers: SetUpAnswers } | undefined>;
  make(session: Session, company: Omit<Follows, 'country'> & { person: string }): Promise<boolean>;
}

/** What is said of an invitation. That one is over, was taken back or never was is the same answer. */
export async function answerInvitation<S>(records: Pick<SetUpOfOne<S>, 'look'>, invitation: S, session: S | undefined, report: Report): Promise<InvitationAnswer> {
  try { return await records.look(invitation, session) ?? { state: 'none' }; } catch (fault) { report(fault); return { state: 'away' }; }
}

/** What stands before the "@", until the person has a record of their own. Nobody is asked for it: agreed are three questions. */
export const nameFrom = (address: string): string => address.split('@')[0] || address;

/** Everything is answered, and right. `zone` is there where the country has not one alone. */
const whole = ({ name, country, zone, size }: SetUpAnswers) => (name !== undefined && country !== undefined && size !== undefined ? followsFrom(country, zone) : undefined);
function questionFor(answers: SetUpAnswers): SetUpAnswer {
  const open = setUpQuestions.find((one) => answers[one] === undefined || (one === 'country' && !followsFrom(answers.country ?? '', answers.zone)));
  return { state: 'question', question: open ?? 'size', answers };
}

/** The question that comes next. Undefined: this person has nothing to set up. */
export async function answerSetUp<S>(records: Pick<SetUpOfOne<S>, 'read'>, session: S | undefined, report: Report): Promise<SetUpAnswer | undefined> {
  try {
    const is = session === undefined ? undefined : await records.read(session);
    return is && questionFor(is.answers);
  } catch (fault) { report(fault); return { state: 'away' }; }
}

/** Whether an answer can be right at all. A country that nobody knows, or that is without its time zone, is refused before anything is kept. */
export const isRightAnswer = (sent: SetUpSent): boolean => !('country' in sent) || followsFrom(sent.country, sent.zone) !== undefined;

/**
 * Keeps an answer. With the last one the company is made, whole or not at all: when that fails the answers are there, and the same press does it again.
 * `maybe`: it can have been done all the same. Then nobody claims either, and the page asks what holds.
 * "made" is said only of the press that made it. Every other one hears that there is nothing to answer any more, and its page looks where the person is now.
 */
export async function takeAnswer<S>(records: Pick<SetUpOfOne<S>, 'answer' | 'make'>, session: S | undefined, sent: SetUpSent, report: Report, maybe: (fault: unknown) => boolean = () => false): Promise<SetUpAnswer | undefined> {
  try {
    if (session === undefined) return undefined;
    const is = await records.answer(session, sent);
    if (!is) return { state: 'nothing' };
    const follows = whole(is.answers);
    // Only the answer to the last question ends it: whoever went back to an earlier one sees the last one again.
    if (!follows || !('size' in sent)) return questionFor(is.answers);
    const { country, ...rest } = follows;
    return { state: await records.make(session, { ...rest, person: nameFrom(is.address) }) ? 'made' : 'nothing' };
  } catch (fault) { report(fault); return { state: maybe(fault) ? 'unknown' : 'away' }; }
}
// ── The settings ──

export interface SettingsOfOne {
  readSettings(): Promise<{ settings: SettingsOfCompany; first: string; people: LogPerson[] } | undefined>;
  changeSetting(who: LogPerson, change: { setting: Exclude<SettingSent['setting'], 'country'>; value: string; sure?: true } | { setting: 'country'; follows: Follows }): Promise<boolean | SameName>;
  handOver(who: LogPerson, to: string): Promise<boolean>;
  changeName(who: LogPerson, name: string): Promise<boolean>;
  readNext(): Promise<{ thing: string; how: 'done' | 'put-away' }[]>;
  changeNext(thing: NextThing, away: boolean): Promise<void>;
}

/** Undefined: nothing is there, as for whoever may not see them. */
export async function answerSettings(own: SettingsOfOne | undefined, report: Report): Promise<SettingsAnswer | undefined> {
  try { const is = await own?.readSettings(); return is && { state: 'settings', ...is }; } catch (fault) { report(fault); return { state: 'away' }; }
}

/** What is changed, or undefined where the new value is not there to be chosen. */
export function changeFrom(sent: SettingSent): Parameters<SettingsOfOne['changeSetting']>[1] | undefined {
  if (sent.setting === 'country') { const follows = followsFrom(sent.value, sent.zone); return follows && { setting: 'country', follows }; }
  const { setting, value } = sent;
  const right = setting === 'currency' ? isKnownCurrency(value) : setting === 'zone' ? isKnownZone(value) : setting === 'dates' || setting === 'numbers' ? isKnownForm(setting, value) : true;
  return right ? { setting, value, ...(sent.sure && { sure: true as const }) } : undefined;
}

/** Does something and says what came of it. Undefined: there is nothing to change for this person. `maybe`: it can have been done all the same. */
export async function answerChanged(work: () => Promise<boolean | SameName | void>, report: Report, maybe: (fault: unknown) => boolean = () => false): Promise<ChangedAnswer | undefined> {
  try { const is = await work(); return is === false ? undefined : typeof is === 'object' ? is : { state: 'changed' }; } catch (fault) { report(fault); return { state: maybe(fault) ? 'unknown' : 'not-done' }; }
}

/** The whole list in its order, and what is done or put away. `own` is not there for whoever is not the first person. */
export async function answerNext(own: Pick<SettingsOfOne, 'readNext'> | undefined, report: Report): Promise<NextAnswer> {
  if (!own) return { state: 'not-yours' };
  try {
    const gone = new Map((await own.readNext()).map(({ thing, how }) => [thing, how]));
    return { state: 'next', things: nextThings.map((thing) => { const how = gone.get(thing); return { thing, ...(how && { gone: how }) }; }) };
  } catch (fault) { report(fault); return { state: 'away' }; }
}
