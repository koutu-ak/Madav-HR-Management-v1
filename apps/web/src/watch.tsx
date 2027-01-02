import { isWatchAnswer, language, WATCH_PATH, wording, type FaultArea, type FrontDoors, type ListedFault, type PartState, type WatchAnswer } from '@madav-hr-management-v1/shared';
import { Empty, Item, Loading, Page, Rows, Section, WentWrong, type State } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';

const words = wording.watch;
/** How often it looks again, in milliseconds: more often while something is away. */
const AGAIN = 10_000;
const SOON = 3000;

type Seen = { answer?: WatchAnswer; number?: string } | 'not there';

/** The page for us: how the parts are, and the faults, each once. The server answers it only while its setting is on. */
export function Watch() {
  const [seen, setSeen] = useState<Seen>();
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(WATCH_PATH, isWatchAnswer, (fault) => { number = numberOf(fault, 'watch'); });
      if (stopped) return;
      setSeen(answer === 'not there' ? answer : { answer, number });
      if (answer !== 'not there') next = setTimeout(look, answer?.whole ? AGAIN : SOON);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, []);
  // The tab says no more than the page: without the setting, that nothing is here.
  useEffect(() => {
    if (seen === 'not there') document.title = wording.tab(wording.notThere.name);
    else if (seen) document.title = wording.tab(words.name);
  }, [seen]);
  if (seen === 'not there') return <NotThere />;
  if (!seen) return <Page><Loading>{wording.loading}</Loading></Page>;
  if (!seen.answer) {
    return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
  }
  return <WatchView {...seen.answer} />;
}

export function WatchView({ alarms, parts, faults, whole, doors }: WatchAnswer) {
  return (
    <Page title={words.title} sub={words.line}>
      {alarms.map(({ kind, place, since }) => (
        <WentWrong key={`${kind} ${place}`} more={words.since(time(since), placeName(place))}>{words.alarm[kind]}</WentWrong>
      ))}
      <Section title={words.parts}>
        <Rows>
          {(Object.keys(words.part) as FaultArea[]).map((part) => <Item key={part} state={states[parts[part]]} name={words.part[part]} sub={words.state[parts[part]]} />)}
        </Rows>
      </Section>
      {doors && <Doors {...doors} />}
      <Section title={words.faults} sub={whole ? words.faultsLine : words.notWhole}>
        {faults.length
          ? <Rows>{faults.map((one) => <Item key={`${one.kind} ${one.place}`} name={words.fault(one.number, words.kind[one.kind])} sub={<FaultLine {...one} />} />)}</Rows>
          : whole && <Empty name={words.none}>{words.noneLine}</Empty>}
      </Section>
    </Page>
  );
}

/** Whether the setting FRONT_DOORS is as many as the questions really came through. */
function Doors({ set, seen }: FrontDoors) {
  const count = (number: number) => number.toLocaleString(language.code);
  const most = seen[0]?.doors;
  return (
    <Section title={words.doors} sub={words.doorsLine}>
      <Rows><Item state={most === undefined ? 'unknown' : most === set ? 'ok' : 'warn'} name={words.doorsSet(count(set))} sub={<>{most !== undefined && `${most === set ? words.doorsRight : words.doorsWrong(count(most))} `}{seen.map(({ doors, questions }) => words.doorsSeen(count(questions), count(doors))).join(' ')}</>} /></Rows>
    </Section>
  );
}

const states: Record<PartState, State> = { well: 'ok', faults: 'warn', away: 'bad', unknown: 'unknown' };

function FaultLine({ place, count, first, last }: ListedFault) {
  const often = count === 1 ? words.once(time(last)) : words.often(count.toLocaleString(language.code), time(first), time(last));
  return <>{words.at(placeName(place))} {often}</>;
}

/** A screen by its name in the menu, a part by its name, and a door of the server just as it is. */
function placeName(place: string): string {
  const id = place.replace(/^screen /, '');
  const names: Record<string, string> = id === place ? words.place : { ...words.place, ...wording.places };
  return Object.hasOwn(names, id) ? names[id] ?? place : place;
}

const clock = new Intl.DateTimeFormat(language.code, { dateStyle: 'medium', timeStyle: 'medium' });
const time = (when: string) => clock.format(new Date(when));
