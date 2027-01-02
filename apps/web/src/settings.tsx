// The settings of a company, for its first person. How a step adds one: docs/reference/setting-up.md.
import {
  BELONGING_ADDRESS, clockIn, companyNameOf, companyParts, companySizes, dayIn, FIRST_PERSON_PATH, isChangedAnswer, isSettingsAnswer, language, numberIn, PART_ADDRESSES, SETTINGS_PATH, wording, YOUR_NAME_PATH,
  type CompanySetting, type SettingsAnswer,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Field, Form, Item, Loading, Page, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { linkTo } from './address.ts';
import { askServer } from './ask.ts';
import { CountryPicker, useCountries } from './country.tsx';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';
import { lookWho } from './who.ts';

const words = wording.settings;
const PAUSE = 3000;
type Shown = Extract<SettingsAnswer, { state: 'settings' }>;
/** What came of the last press, and where it was pressed. */
interface Said { at: string; words: string; bad?: boolean; number?: string; /** Another one has that name: this does it all the same, or not. */ again?: () => void; no?: () => void }

export function Settings() {
  const [seen, setSeen] = useState<{ shown?: Shown; number?: string } | 'not there'>();
  const [said, setSaid] = useState<Said>();
  const [turn, setTurn] = useState(0);
  /** They have handed over, so this page is theirs no more. What was done is said once more. */
  const [over, setOver] = useState<string>();
  const busy = useRef(false);
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(SETTINGS_PATH, isSettingsAnswer, (fault) => { number = numberOf(fault, 'settings'); });
      if (stopped) return;
      setSeen((before) => (answer === 'not there' ? answer : answer?.state === 'settings' ? { shown: answer } : { ...(before !== 'not there' && before?.shown && { shown: before.shown }), number: number ?? '' }));
      if (answer !== 'not there' && answer?.state !== 'settings') next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [turn]);
  const change = useCallback(async (at: string, path: string, what: object, done: string) => {
    if (busy.current) return;
    busy.current = true;
    setSaid(undefined);
    let number: string | undefined;
    const answer = await askServer(path, isChangedAnswer, (fault) => { number = numberOf(fault, 'settings'); }, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });
    busy.current = false;
    if (at === 'first' && answer !== 'not there' && answer?.state === 'changed') { setOver(done); return; }
    if (answer !== 'not there' && answer?.state === 'same-name') {
      const { same, sameClosed } = wording.parts;
      setSaid({ at, words: answer.open ? same(answer.name) : sameClosed(answer.name), again: () => { void change(at, path, { ...what, sure: true }, done); }, no: () => setSaid(undefined) });
      return;
    }
    if (answer !== 'not there') setSaid(answer?.state === 'changed' ? { at, words: done } : { at, words: answer?.state === 'not-done' || answer?.state === 'away' ? words.notDone : words.inDoubt, bad: true, number });
    // The names at the top can be others now, and what stands here too.
    await lookWho();
    setTurn((one) => one + 1);
  }, []);
  const there = seen === 'not there' ? false : seen && true;
  useEffect(() => { if (there !== undefined) document.title = wording.tab(there ? words.name : wording.notThere.name); }, [there]);
  if (over !== undefined) return <Page live title={words.title} sub={over}><Button {...linkTo('/')}>{wording.notThere.back}</Button></Page>;
  if (!seen) return <Page><Loading>{wording.loading}</Loading></Page>;
  if (seen === 'not there') return <NotThere />;
  if (!seen.shown) return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
  return <SettingsView {...seen.shown} said={said} onChange={change} />;
}

type Change = (at: string, path: string, what: object, done: string) => Promise<void>;
const Told = ({ at, said }: { at: string; said?: Said }) => said?.at === at && (said.again ? <div role="alert"><p>{said.words}</p><Controls><Button onClick={said.again}>{wording.parts.meant}</Button><Button onClick={said.no}>{wording.parts.notMeant}</Button></Controls></div> : said.bad ? <div role="alert"><WentWrong more={said.number && wording.fault.number(said.number)}>{said.words}</WentWrong></div> : <p role="status">{said.words}</p>);

export function SettingsView({ settings, people, first, said, onChange }: Shown & { said?: Said; onChange: Change }) {
  const { list } = useCountries('settings');
  const [country, setCountry] = useState(false);
  const [to, setTo] = useState('');
  const [wrong, setWrong] = useState(false);
  const set = (setting: CompanySetting, value: string, zone?: string) => { void onChange(setting, SETTINGS_PATH, { setting, value, ...(zone !== undefined && { zone }) }, words.saved); };
  const me = people.find(({ id }) => id === first);
  const others = people.filter(({ id }) => id !== first);
  const now = new Date();
  const choices = (setting: 'currency' | 'dates' | 'numbers' | 'zone'): { value: string; name: string }[] => {
    const all = list && {
      currency: () => list.currencies.map(({ id, name }) => ({ value: id, name: `${name} (${id})` })),
      dates: () => list.dates.map((form) => ({ value: form, name: dayIn(form, settings.zone, now) })),
      numbers: () => list.numbers.map((form) => ({ value: form, name: form })),
      zone: () => Object.entries(list.zones).map(([value, name]) => ({ value, name })).sort((a, b) => a.name.localeCompare(b.name, language.code)),
    }[setting]();
    // What holds now is there in any case, also while the list is on its way.
    return all?.some(({ value }) => value === settings[setting]) ? all : [{ value: settings[setting], name: settings[setting] }, ...all ?? []];
  };
  return (
    <Page title={words.title} sub={words.line}>
      <Section title={words.about}>
        <NameForm key={settings.name} label={words.setting.name} name={settings.name} wrong={words.wrongName} onSave={(name) => set('name', name)} />
        <Told at="name" said={said} />
        <Controls><Choice label={words.setting.size} value={settings.size} of={companySizes.map((one) => ({ value: one, name: wording.setUp.size[one] }))} onChange={(size) => set('size', size)} /></Controls>
        <Told at="size" said={said} />
      </Section>
      <Section title={words.setting.country} sub={words.followsLine}>
        {country
          ? <><CountryPicker screen="settings" done={words.changeCountry} onChoose={(value, zone) => { setCountry(false); set('country', value, zone); }} /><Controls><Button onClick={() => setCountry(false)}>{words.keepCountry}</Button></Controls></>
          : <Rows><Item name={list?.countries.find(({ id }) => id === settings.country)?.name ?? settings.country} action={<Button label={words.changeCountry} onClick={() => setCountry(true)}>{words.change}</Button>} /></Rows>}
        <Told at="country" said={said} />
      </Section>
      <Section title={words.follows} sub={words.now(dayIn(settings.dates, settings.zone, now), clockIn(settings.zone, now), numberIn(settings.numbers, 1_234_567.89))}>
        <Controls>
          {(['currency', 'dates', 'numbers', 'zone'] as const).map((one) => <Choice key={one} label={words.setting[one]} value={settings[one]} of={choices(one)} onChange={(value) => set(one, value)} />)}
        </Controls>
        {(['currency', 'dates', 'numbers', 'zone'] as const).map((one) => <Told key={one} at={one} said={said} />)}
      </Section>
      <Section title={words.more} sub={words.moreLine}>
        <Controls>
          {companyParts.toReversed().map((part) => <Button key={part} {...linkTo(PART_ADDRESSES[part])}>{wording.parts.name[part]}</Button>)}
          <Button {...linkTo(BELONGING_ADDRESS)}>{wording.parts.who.name}</Button>
        </Controls>
      </Section>
      {me && (
        <Section title={words.you} sub={words.youLine}>
          <NameForm key={me.name} label={words.yourName} name={me.name} wrong={words.wrongName} onSave={(name) => { void onChange('you', YOUR_NAME_PATH, { name }, words.saved); }} />
          <Told at="you" said={said} />
        </Section>
      )}
      <Section title={words.first} sub={me && words.firstIs(me.name)}>
        {others.length ? (
          <>
            <p>{words.firstLine}</p>
            <Form onSubmit={() => { const next = others.find(({ id }) => id === to); setWrong(!next); if (next) void onChange('first', FIRST_PERSON_PATH, { person: next.id }, words.handedOver(next.name)); }}>
              <Choice label={words.to} value={to} onChange={(one) => { setWrong(false); setTo(one); }} of={[{ value: '', name: words.toNobody }, ...others.map(({ id, name }) => ({ value: id, name }))]} />
              <Button submit>{words.handOver}</Button>
            </Form>
            {wrong && <p role="alert">{words.wrongPerson}</p>}
          </>
        ) : <p>{words.firstAlone}</p>}
        <Told at="first" said={said} />
      </Section>
    </Page>
  );
}

/** A name, with the press that saves it. */
export function NameForm({ label, name, wrong, onSave }: { label: string; name: string; wrong: string; onSave: (name: string) => void }) {
  const [typed, setTyped] = useState(name);
  const [not, setNot] = useState(false);
  const save = () => { const right = companyNameOf(typed); setNot(right === undefined); if (right !== undefined) onSave(right); };
  return (
    <>
      <Form onSubmit={save}><Field kind="text" label={label} value={typed} onChange={setTyped} /><Button submit label={words.saveOf(label)}>{words.save}</Button></Form>
      {not && <p role="alert">{wrong}</p>}
    </>
  );
}
