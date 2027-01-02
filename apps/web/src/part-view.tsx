// What the pages of places, teams, legal companies and people share: asking for them, pressing something, and choosing one of many. docs/reference/places-and-teams.md.
import {
  BELONGING_PATH, isBelongingAnswer, isPartAnswer, isPartsAnswer, language, PARTS_PATH, plainName, TEAM_LEVELS, wording,
  type BelongingPerson, type ListedTeam, type PartAnswer, type PartsOfCompany,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Field, Loading, Page, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';
import { press } from './press.ts';

const words = wording.parts;
const PAUSE = 3000;
/** So many stand in a list at first, and so many more come with each press. */
const AT_ONCE = 50;
/** With more than so many, a list and a choice can be searched. */
const FEW = 10;

export interface Now extends PartsOfCompany { /** Empty where the page has nothing to do with them. */ people: BelongingPerson[] }
/** Everything there is now. Undefined: nobody answers. */
async function lookNow(withPeople: boolean, heard: (number: string) => void = () => undefined): Promise<Now | 'not there' | undefined> {
  const tell = (fault: Parameters<typeof numberOf>[0]) => heard(numberOf(fault, 'parts'));
  const [parts, people] = await Promise.all([askServer(PARTS_PATH, isPartsAnswer, tell), withPeople ? askServer(BELONGING_PATH, isBelongingAnswer, tell) : { state: 'belonging' as const, people: [] }]);
  if (parts === 'not there' || people === 'not there') return 'not there';
  if (parts?.state !== 'parts' || people?.state !== 'belonging') return undefined;
  const { places, teams, legalCompanies } = parts;
  return { places, teams, legalCompanies, people: people.people };
}

/** What came of the last press, and where it was pressed. `again`: another one has that name, and this does it all the same. */
export interface Said { at: string; words: string; bad?: boolean; trying?: boolean; number?: string; again?: () => void }
export interface Act {
  /** Where it is said what came of it. */
  at: string;
  path: string;
  method: 'POST' | 'PUT';
  what: object;
  /** What is said when it was done. */
  done: string;
  isDone: (now: Now) => boolean;
  /** After it was done. */
  then?: () => void;
  /** What is said instead of the usual, for what came of it. */
  says?: Partial<Record<PartAnswer['state'], string>>;
}
const SAYS: Partial<Record<PartAnswer['state'], string>> = { circle: words.circle, 'too-deep': words.tooDeep(String(TEAM_LEVELS)), closed: words.wasClosed, last: words.onlyOne, asks: words.asksAgain };

/** Asks for everything, with the people where the page is about them, and has the one way to change something. */
export function useNow(withPeople = false) {
  const [seen, setSeen] = useState<{ now?: Now; number?: string } | 'not there'>();
  const [said, setSaid] = useState<Said>();
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const now = await lookNow(withPeople, (is) => { number = is; });
      if (stopped) return;
      setSeen((before) => (now === undefined ? { ...(before !== 'not there' && before?.now && { now: before.now }), number: number ?? '' } : now === 'not there' ? now : { now }));
      if (now === undefined) next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [turn, withPeople]);
  const change = useCallback(async (act: Act): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setSaid(undefined);
    const { at, path, method, what, done, isDone, then, says } = act;
    const came = await press({
      path, method, what, isAnswer: isPartAnswer, screen: 'parts', goesOn: () => here.current,
      look: () => lookNow(withPeople), isDone: (now) => now !== 'not there' && isDone(now), doubt: () => setSaid({ at, words: words.inDoubt, bad: true, trying: true }),
    });
    busy.current = false;
    if (!came) return;
    const { number } = came;
    const answer = 'answer' in came ? came.answer : undefined;
    if ('found' in came) setSaid(came.found === 'done' ? { at, words: words.foundDone } : { at, words: words.foundNotDone, bad: true, number });
    else if (answer === 'not there') setSaid(undefined);
    else if (answer?.state === 'changed') setSaid({ at, words: done });
    else if (answer?.state === 'same-name') setSaid({ at, words: answer.open ? words.same(answer.name) : words.sameClosed(answer.name), again: () => { void change({ ...act, what: { ...what, sure: true } }); } });
    else setSaid({ at, words: (answer && (says?.[answer.state] ?? SAYS[answer.state])) ?? words.notDone, bad: true, number });
    if (answer !== 'not there' && answer?.state === 'changed' || ('found' in came && came.found === 'done')) then?.();
    setTurn((one) => one + 1);
  }, [withPeople]);
  return { seen, said, change, forget: useCallback(() => setSaid(undefined), []) };
}

/** What stands there until everything is known, or where nothing is. */
export function Waiting({ seen }: { seen: ReturnType<typeof useNow>['seen'] }) {
  if (!seen) return <Page><Loading>{wording.loading}</Loading></Page>;
  if (seen === 'not there') return <NotThere />;
  return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
}
/** The tab is named once it is known what stands there. */
export function useTabName(name: string | undefined): void { useEffect(() => { if (name !== undefined) document.title = wording.tab(name); }, [name]); }

/** What came of a press, beside it. */
export function Told({ at, said, onNo }: { at: string; said?: Said; onNo: () => void }) {
  if (said?.at !== at) return null;
  if (said.again) return <div role="alert"><p>{said.words}</p><Controls><Button onClick={said.again}>{words.meant}</Button><Button onClick={onNo}>{words.notMeant}</Button></Controls></div>;
  return said.bad ? <div role="alert"><WentWrong trying={said.trying} more={said.number && wording.fault.number(said.number)}>{said.words}</WentWrong></div> : <p role="status">{said.words}</p>;
}

export interface Option { value: string; name: string }
/** One of a few, or of many: then it can be searched first. What is chosen stays in the list, whatever is typed. */
export function PartChoice({ label, search, value, of, first, onChange }: { label: string; search: string; value: string; of: Option[]; /** What stands before all others, such as "none". */ first: Option[]; onChange: (value: string) => void }) {
  const [typed, setTyped] = useState('');
  const fits = like(typed);
  return (
    <>
      {of.length > FEW && <Field kind="search" label={search} value={typed} onChange={setTyped} />}
      <Choice label={label} value={value} onChange={onChange} of={[...first, ...of.filter((one) => one.value === value || fits(one.name))]} />
    </>
  );
}
/** Whether a name holds what was typed, whatever the capitals, blanks and accents. */
const like = (typed: string) => { const wanted = plainName(typed); return (name: string) => plainName(name).includes(wanted); };

/** A list one can search, a part of it at a time. */
export function LongList<T>({ title, sub, label, all, name, row, none }: { title: string; sub?: string; label: string; all: T[]; name: (one: T) => string; row: (one: T) => ReactNode; none: ReactNode }) {
  const [typed, setTyped] = useState('');
  const [many, setMany] = useState(AT_ONCE);
  const fits = like(typed);
  const found = typed.trim() ? all.filter((one) => fits(name(one))) : all;
  const left = found.length - many;
  return (
    <Section title={title} sub={sub}>
      {all.length > FEW && <Controls><Field kind="search" label={label} value={typed} onChange={(one) => { setTyped(one); setMany(AT_ONCE); }} /></Controls>}
      {found.length > 0 && <Rows>{found.slice(0, many).map(row)}</Rows>}
      {!found.length && none}
      {left > 0 && <Controls><Button onClick={() => setMany((one) => one + AT_ONCE)}>{words.more(left.toLocaleString(language.code))}</Button></Controls>}
    </Section>
  );
}

/** Each team with those above it, the nearest first. */
export function teamPaths(teams: ListedTeam[]): Map<string, { above: string; whole: string }> {
  const byKey = new Map(teams.map((one) => [one.id, one]));
  const made = new Map<string, { above: string; whole: string }>();
  // PostgreSQL lets no circle in. This goes no farther than teams can stand, all the same.
  const pathOf = ({ id, name, above: over }: ListedTeam, level = 1): { above: string; whole: string } => {
    const kept = made.get(id);
    if (kept) return kept;
    const next = over === undefined || level >= TEAM_LEVELS ? undefined : byKey.get(over);
    const above = next ? pathOf(next, level + 1).whole : '';
    const path = { above, whole: above ? words.standsUnder(name, above) : name };
    made.set(id, path);
    return path;
  };
  for (const one of teams) pathOf(one);
  return made;
}
