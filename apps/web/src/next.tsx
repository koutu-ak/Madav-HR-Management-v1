// The list of what comes next, on Home, for the first person of a company. How a step adds to it: docs/reference/setting-up.md.
import { isChangedAnswer, isNextAnswer, NEXT_PATH, SETTINGS_ADDRESS, wording, type NextAnswer, type NextThing } from '@madav-hr-management-v1/shared';
import { Button, Controls, Item, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useRef, useState } from 'react';
import { linkTo } from './address.ts';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';

const words = wording.next;
const PAUSE = 3000;

/** Where each one is done. One without an address is not built yet, and says so. */
export const WHERE: Partial<Record<NextThing, string>> = { 'your-name': SETTINGS_ADDRESS };

type Things = Extract<NextAnswer, { state: 'next' }>['things'];

export function Next() {
  const [things, setThings] = useState<Things>();
  const [failed, setFailed] = useState<string>();
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const answer = await askServer(NEXT_PATH, isNextAnswer, (fault) => { numberOf(fault, 'home'); });
      if (stopped || answer === 'not there') return;
      // Without it Home is still Home, so nothing is said of it: it comes as soon as it can.
      if (answer?.state === 'next') setThings(answer.things); else if (answer?.state !== 'not-yours') next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [turn]);
  const change = async (thing: NextThing, away: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setFailed(undefined);
    let number: string | undefined;
    const answer = await askServer(NEXT_PATH, isChangedAnswer, (fault) => { number = numberOf(fault, 'home'); }, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ thing, away }) });
    busy.current = false;
    if (answer === 'not there') return;
    if (answer?.state !== 'changed') setFailed(number ?? '');
    setTurn((one) => one + 1);
  };
  return things ? <NextView things={things} failed={failed} onChange={(thing, away) => { void change(thing, away); }} /> : null;
}

export function NextView({ things, failed, onChange }: { things: Things; failed?: string; onChange: (thing: NextThing, away: boolean) => void }) {
  const [stands, gone] = [things.filter((one) => !one.gone), things.filter((one) => one.gone)];
  return (
    <>
      {failed !== undefined && <div role="alert"><WentWrong more={failed && wording.fault.number(failed)}>{words.notDone}</WentWrong></div>}
      {stands.length > 0 && (
        <Section title={words.title} sub={words.line}>
          <Rows>
            {stands.map(({ thing }) => {
              const where = WHERE[thing];
              return (
                <Item
                  key={thing} name={words.thing[thing]} sub={where === undefined ? `${words.about[thing]} ${words.later}` : words.about[thing]}
                  action={<Controls>{where !== undefined && <Button label={words.openOf(words.thing[thing])} {...linkTo(where)}>{words.open}</Button>}<Button label={words.awayOf(words.thing[thing])} onClick={() => onChange(thing, true)}>{words.away}</Button></Controls>}
                />
              );
            })}
          </Rows>
        </Section>
      )}
      {gone.length > 0 && (
        <Section title={words.gone}>
          <Rows>{gone.map(({ thing, gone: how }) => <Item key={thing} {...(how === 'done' && { state: 'ok' as const })} name={words.thing[thing]} sub={how && words.how[how]} action={<Button label={words.backOf(words.thing[thing])} onClick={() => onChange(thing, false)}>{words.back}</Button>} />)}</Rows>
        </Section>
      )}
      <Controls><Button {...linkTo(SETTINGS_ADDRESS)}>{words.settings}</Button></Controls>
    </>
  );
}
