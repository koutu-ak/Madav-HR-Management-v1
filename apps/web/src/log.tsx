import {
  companyParts, inAddress, isLogAnswer, isLogKeepAnswer, keepMonths, language, LOG_KEEP_PATH, LOG_PATH, logKinds, monthsInWords, wording,
  type CompanyPart, type CompanySetting, type LogAnswer, type LogKeep, type LogKind, type LogLine, type LogSearch,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Empty, Field, Item, Loading, Page, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';

const words = wording.log;
/** Before it asks again while the records are away, and after the last letter that was typed, in milliseconds. */
const AGAIN = 3000;
const TYPED = 300;
/** So long the server can still be at work on a change whose answer was lost. Only what it says after that is what holds. */
const SETTLES = 5000;

type Shown = Extract<LogAnswer, { state: 'log' }>;
/** `turn`: which search it answers. */
type Seen = { shown?: Shown; number?: string; turn: number } | 'not there';
/** No answer came to a change. `asked`: since then the page has heard twice what holds, and it was the same. */
interface Doubt { asked?: boolean; number?: string }
/** What stands in the three fields of the search. */
export interface Wanted { person: string; day: string; kind: string }
const NOTHING: Wanted = { person: '', day: '', kind: '' };

/** A day as the field gives it, from its beginning to that of the next one, where the person is. One that is only half typed is none. */
export function dayOf(day: string): Pick<LogSearch, 'from' | 'to'> {
  const from = new Date(`${day}T00:00`);
  if (!/^[12]\d{3}-\d\d-\d\d$/.test(day) || Number.isNaN(from.getTime())) return {};
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}
const searchFor = ({ person, day, kind }: Wanted): LogSearch => ({ ...(person.trim() && { person: person.trim() }), ...(kind && { kind: kind as LogKind }), ...dayOf(day) });

/** The log of the person's own company: who did what, when and for whom, and how long it is kept. */
export function Log() {
  const [wanted, setWanted] = useState(NOTHING);
  const [seen, setSeen] = useState<Seen>();
  const [older, setOlder] = useState<{ asking?: boolean; number?: string }>({});
  const [doubt, setDoubt] = useState<Doubt>();
  /** What the server has said since the answer was lost, and since when it says so. */
  const heard = useRef<{ keep?: string; since: number }>(undefined);
  /** The field for how long begins anew with what the records say. */
  const [fresh, setFresh] = useState(0);
  // An answer that comes after another search was begun is let go.
  const turn = useRef(0);
  const ask = useCallback(async (search: LogSearch) => {
    let number: string | undefined;
    const answer = await askServer(`${LOG_PATH}${inAddress(search)}`, isLogAnswer, (fault) => { number = numberOf(fault, 'log'); });
    return { answer, number };
  }, []);

  const search = inAddress(searchFor(wanted));
  const [again, setAgain] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    const own = turn.current += 1;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const { answer, number } = await ask(searchFor(wanted));
      if (turn.current !== own) return;
      setOlder({});
      setSeen(answer === 'not there' ? answer : { shown: answer?.state === 'log' ? answer : undefined, number, turn: own });
      if (answer !== 'not there' && answer?.state === 'log' && heard.current) {
        const keep = JSON.stringify(answer.keep);
        if (heard.current.keep !== keep) {
          heard.current = { keep, since: Date.now() };
          setFresh((one) => one + 1);
        }
        const left = heard.current.since + SETTLES - Date.now();
        if (left > 0) next = setTimeout(look, left);
        else { heard.current = undefined; setDoubt((one) => one && { ...one, asked: true }); }
      }
      if (answer !== 'not there' && answer?.state !== 'log') next = setTimeout(look, AGAIN);
    };
    next = setTimeout(look, first.current ? 0 : TYPED);
    first.current = false;
    return () => { turn.current += 1; clearTimeout(next); };
  }, [search, again, ask]);

  const more = async () => {
    // While another search is on its way, the lines that are shown are still those of the one before. Nothing is added to them.
    if (!seen || seen === 'not there' || !seen.shown || older.asking || seen.turn !== turn.current) return;
    const { shown, turn: own } = seen;
    setOlder({ asking: true });
    const { answer, number } = await ask({ ...searchFor(wanted), before: shown.lines.at(-1)?.number });
    if (turn.current !== own) return;
    if (answer === 'not there' || answer?.state !== 'log') { setOlder({ number: number ?? '' }); return; }
    setOlder({});
    setSeen({ shown: { ...answer, lines: [...shown.lines, ...answer.lines] }, turn: own });
  };
  const change = async (months: number) => {
    let number: string | undefined;
    setDoubt(undefined);
    heard.current = undefined;
    const answer = await askServer(LOG_KEEP_PATH, isLogKeepAnswer, (fault) => { number = numberOf(fault, 'log'); }, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ months }) });
    // Only the server can say that nothing was done. Without its word the page asks what holds now.
    if (answer === 'not there' || answer?.state === 'not-done' || answer?.state === 'away') return { number: number ?? '' };
    if (answer?.state !== 'changed') { heard.current = { since: 0 }; setDoubt({ number }); }
    setAgain((one) => one + 1);   // its line stands in the log now
    return {};
  };

  const there = seen === 'not there' ? false : seen && true;
  useEffect(() => { if (there !== undefined) document.title = wording.tab(there ? words.name : wording.notThere.name); }, [there]);
  if (!seen) return <Page><Loading>{wording.loading}</Loading></Page>;
  if (seen === 'not there') return <NotThere />;
  if (!seen.shown) return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
  return <LogView {...seen.shown} wanted={wanted} older={older} doubt={doubt} fresh={fresh} onSearch={setWanted} onMore={more} onChange={change} />;
}

interface ViewProps extends Shown {
  wanted: Wanted;
  /** The older lines: they are on their way, or did not come. */
  older?: { asking?: boolean; number?: string };
  doubt?: Doubt;
  fresh?: number;
  onSearch: (wanted: Wanted) => void;
  onMore: () => void;
  onChange: (months: number) => Promise<{ number?: string }>;
}

export function LogView({ lines, more, keep, broken, wanted, older = {}, doubt, fresh, onSearch, onMore, onChange }: ViewProps) {
  const { search } = words;
  const kinds = [{ value: '', name: search.all }, ...(Object.keys(logKinds) as LogKind[]).map((kind) => ({ value: kind, name: words.kind[kind] }))];
  const searches = wanted.person !== '' || wanted.day !== '' || wanted.kind !== '';
  return (
    <Page title={words.title} sub={words.line}>
      {broken !== undefined && <WentWrong more={words.brokenLine}>{broken === 'keep' ? words.brokenKeep : words.broken(count(broken))}</WentWrong>}
      {keep.next && <Rows><Item state="warn" name={words.keepWaits(monthsInWords(keep.next.months), day(keep.next.from))} sub={words.keepWaitsLine(monthsInWords(keep.months))} /></Rows>}
      <Keep key={`${keep.months} ${keep.next?.months} ${fresh}`} keep={keep} doubt={doubt} onChange={onChange} />
      <Section title={words.lines} sub={words.linesLine}>
        <Controls>
          <Field kind="search" label={search.person} value={wanted.person} onChange={(person) => onSearch({ ...wanted, person })} />
          <Field kind="date" label={search.day} value={wanted.day} onChange={(one) => onSearch({ ...wanted, day: one })} />
          <Choice label={search.kind} value={wanted.kind} of={kinds} onChange={(kind) => onSearch({ ...wanted, kind })} />
          {searches && <Button onClick={() => onSearch(NOTHING)}>{search.clear}</Button>}
        </Controls>
        {lines.length > 0 && <Rows>{lines.map((line) => <Item key={line.number} name={line.kind === 'unknown' ? words.unknownKind : words.kind[line.kind]} sub={<LineOf {...line} />} />)}</Rows>}
        {!lines.length && (searches ? <Empty name={words.notFound}>{words.notFoundLine}</Empty> : <Empty name={words.none}>{words.noneLine}</Empty>)}
        {older.asking && <Loading>{wording.loading}</Loading>}
        {older.number !== undefined && <WentWrong action={<Button onClick={onMore}>{wording.broken.again}</Button>} more={older.number && wording.fault.number(older.number)}>{wording.away.title}</WentWrong>}
        {more && !older.asking && older.number === undefined && <More key={lines.at(-1)?.number} onMore={onMore} />}
      </Section>
    </Page>
  );
}

/** Asks for the older lines by itself as soon as it comes into sight. It is a press too, for whoever goes down without looking. */
function More({ onMore }: { onMore: () => void }) {
  const place = useRef<HTMLDivElement>(null);
  const latest = useRef(onMore);
  useEffect(() => { latest.current = onMore; });
  useEffect(() => {
    const watch = new IntersectionObserver((seen) => { if (seen.some((one) => one.isIntersecting)) latest.current(); });
    if (place.current) watch.observe(place.current);
    return () => watch.disconnect();
  }, []);
  return <div ref={place}><Button onClick={onMore}>{words.more}</Button></div>;
}

/** How long the lines are kept, and the one thing that can be changed here. */
function Keep({ keep, doubt, onChange }: { keep: LogKeep; doubt?: Doubt; onChange: ViewProps['onChange'] }) {
  const now = keep.next?.months ?? keep.months;
  const [months, setMonths] = useState(now);
  const [failed, setFailed] = useState<string>();
  const [asking, setAsking] = useState(false);
  const change = async () => {
    if (asking) return;
    setAsking(true);
    setFailed(undefined);
    const { number } = await onChange(months);
    setAsking(false);
    setFailed(number);
  };
  // Nobody knows yet what holds, so nothing new is chosen meanwhile.
  const unknown = doubt !== undefined && !doubt.asked;
  const choices = [...new Set([...keepMonths, keep.months, now])].sort((a, b) => a - b);
  return (
    <Section title={words.keep} sub={words.keepLine}>
      <Controls>
        <Choice label={words.keepFor} disabled={unknown} value={String(months)} of={choices.map((one) => ({ value: String(one), name: monthsInWords(one) }))} onChange={(one) => setMonths(Number(one))} />
        {months !== now && !unknown && <Button onClick={() => { void change(); }}>{words.keepChange}</Button>}
      </Controls>
      {doubt && (unknown || months === now) && <WentWrong trying={!doubt.asked} more={doubt.number && wording.fault.number(doubt.number)}>{doubt.asked ? words.asked : words.inDoubt}</WentWrong>}
      {failed !== undefined && <WentWrong more={failed && wording.fault.number(failed)}>{words.notDone}</WentWrong>}
    </Section>
  );
}

/** Who, when and for whom, and what else the line of this kind says. */
function LineOf({ at, kind, who, forWhom, fields, names = {} }: LogLine) {
  const { months, before, from, to, count: many } = fields;
  const which = companyParts.some((one) => one === fields.part) ? words.part[fields.part as CompanyPart] : words.partWithout;
  const part = (field: string): string => {
    const one = names[field];
    if (!one) return words.partNone;
    if (one.name === undefined) return words.partUnknown;
    const name = one.then === undefined ? words.partNamed(one.name) : words.partThen(one.name, one.then);
    return one.before === undefined ? name : words.partBefore(name, one.before);
  };
  return (
    <>
      {words.who(who ?? words.theApp, time(at))}
      {forWhom !== undefined && ` ${words.forWhom(forWhom)}`}
      {kind === 'log-keep-changed' && ` ${words.keepChanged(monthsInWords(Number(months)), monthsInWords(Number(before)), day(String(from)))}`}
      {kind === 'company-changed' && ` ${words.settingChanged(wording.settings.setting[fields.setting as CompanySetting])}`}
      {names.key && fields.part !== undefined && ` ${words.partIs(which, part('key'))}`}
      {kind === 'belonging-changed' && ` ${words.partFrom(which, part('was'), part('is'))}`}
      {kind === 'team-moved' && ` ${words.teamMoved(part('key'), part('was'), part('is'))}`}
      {kind === 'log-removed' && ` ${words.removed(words.lineCount(count(Number(many)), many === 1), day(String(from)), day(String(to)), monthsInWords(Number(months)))}`}
    </>
  );
}

const count = (number: number) => number.toLocaleString(language.code);
const clock = new Intl.DateTimeFormat(language.code, { dateStyle: 'medium', timeStyle: 'medium' });
const calendar = new Intl.DateTimeFormat(language.code, { dateStyle: 'long' });
const time = (when: string) => clock.format(new Date(when));
const day = (when: string) => calendar.format(new Date(when));
