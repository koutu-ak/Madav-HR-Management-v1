// The pages of places, teams and legal companies, each with a page for one of them, and who is where. docs/reference/places-and-teams.md.
import {
  BELONGING_ADDRESS, BELONGING_PATH, clockIn, companyNameOf, companyParts, language, PART_ADDRESSES, PART_PATHS, wording,
  type BelongingPerson, type BelongingSent, type CompanyPart, type ListedLegalCompany, type ListedPlace, type ListedTeam,
} from '@madav-hr-management-v1/shared';
import { Button, Controls, Empty, Field, Form, Item, Loading, Page, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { linkTo } from './address.ts';
import { CountryPicker, useCountries } from './country.tsx';
import { NotThere } from './not-there.tsx';
import { LongList, PartChoice, teamPaths, Told, useNow, useTabName, Waiting, type Act, type Now, type Option, type Said } from './part-view.tsx';
import { NameForm } from './settings.tsx';
import { lookWho } from './who.ts';

const words = wording.parts;
type Listed = ListedPlace | ListedTeam | ListedLegalCompany;
const listOf = (now: Now, part: CompanyPart): Listed[] => ({ place: now.places, team: now.teams, 'legal-company': now.legalCompanies })[part];
const count = (number: number) => number.toLocaleString(language.code);

/** A key nobody has yet. It is made here, so that the page finds again what it added when the answer was lost. */
function newKey(): string {
  const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((one, i) => (i === 6 ? (one & 0x0f) | 0x40 : i === 8 ? (one & 0x3f) | 0x80 : one).toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** What can be chosen: only what is open. Teams say what they stand under, so that two of one name are told apart. */
function optionsOf(now: Now, part: CompanyPart, but?: string): Option[] {
  const paths = part === 'team' ? teamPaths(now.teams) : undefined;
  return listOf(now, part).filter(({ open, id }) => open && id !== but).map(({ id, name }) => ({ value: id, name: paths?.get(id)?.whole ?? name }));
}

interface ViewProps { now: Now; said?: Said; onAct: (act: Act) => void; onNo: () => void }

export function PartsScreen({ part, id }: { part: CompanyPart; id?: string }) {
  const { seen, said, change, forget } = useNow();
  const now = seen !== 'not there' ? seen?.now : undefined;
  const one = id === undefined ? undefined : now && listOf(now, part).find((is) => is.id === id);
  const there = id === undefined || one !== undefined;
  useTabName(seen === 'not there' || (now && !there) ? wording.notThere.name : now && (one?.name ?? words.name[part]));
  if (!now) return <Waiting seen={seen} />;
  const props = { now, part, said, onAct: (act: Act) => { void change(act); }, onNo: forget };
  if (id === undefined) return <PartsView {...props} />;
  return one ? <OnePartView {...props} one={one} /> : <NotThere />;
}

/** Where else one can go from here. The legal companies are among it only where there are several: with one, nobody ever hears of them. */
function Beside({ now, but }: { now: Now; but: CompanyPart | 'who' }) {
  return (
    <Controls>
      {companyParts.filter((part) => part !== but && (part !== 'legal-company' || now.legalCompanies.length > 1)).map((part) => <Button key={part} {...linkTo(PART_ADDRESSES[part])}>{words.name[part]}</Button>)}
      {but !== 'who' && <Button {...linkTo(BELONGING_ADDRESS)}>{words.who.name}</Button>}
    </Controls>
  );
}

/** A list, and how one more is added. */
export function PartsView({ now, part, said, onAct, onNo }: ViewProps & { part: CompanyPart }) {
  const { list } = useCountries('parts');
  /** After each that was added, the form begins anew. */
  const [fresh, setFresh] = useState(0);
  const all = listOf(now, part);
  const paths = teamPaths(now.teams);
  const nameOf = (one: Listed) => paths.get(one.id)?.whole ?? one.name;
  const about = (one: Listed) => [
    'country' in one ? words.inCountry(list?.countries.find(({ id }) => id === one.country)?.name ?? one.country) : paths.get(one.id)?.above ? words.under(paths.get(one.id)?.above ?? '') : '',
    'main' in one && one.main ? words.main : '',
    one.people ? words.people(count(one.people), one.people === 1) : '',
  ].filter(Boolean).join(' ');
  const row = (one: Listed) => <Item key={one.id} name={one.name} sub={about(one)} action={<Button label={words.changeOf(nameOf(one))} {...linkTo(`${PART_ADDRESSES[part]}/${one.id}`)}>{words.change}</Button>} />;
  const [open, closed] = [all.filter((one) => one.open), all.filter((one) => !one.open)];
  return (
    <Page title={words.title[part]} sub={words.line[part]}>
      <Section title={words.add[part]}>
        <AddForm key={fresh} now={now} part={part} onAct={(act) => onAct({ ...act, then: () => setFresh((one) => one + 1) })} />
        <Told at="add" said={said} onNo={onNo} />
      </Section>
      <LongList title={words.listed} label={words.search[part]} all={open} name={nameOf} row={row} none={open.length ? <Empty name={words.notFound}>{words.notFoundLine}</Empty> : <Empty name={words.none[part]}>{words.noneLine}</Empty>} />
      {closed.length > 0 && <LongList title={words.closedOnes} sub={words.closedLine} label={words.search[part]} all={closed} name={nameOf} row={row} none={<Empty name={words.notFound}>{words.notFoundLine}</Empty>} />}
      <Beside now={now} but={part} />
    </Page>
  );
}

function AddForm({ now, part, onAct }: { now: Now; part: CompanyPart; onAct: (act: Act) => void }) {
  const [id] = useState(newKey);
  const [name, setName] = useState('');
  const [wrong, setWrong] = useState(false);
  const [above, setAbove] = useState('');
  const { list, number } = useCountries('parts');
  const [chosen, setChosen] = useState<{ country: string; zone?: string }>();
  const [other, setOther] = useState(false);
  // Most places lie where the company does, so its country stands there already, where its time zone is known too.
  const main = now.legalCompanies.find((one) => one.main);
  const usual = main && list?.countries.find((one) => one.id === main.country);
  const where = chosen ?? (usual && (usual.zones.length === 1 ? { country: usual.id } : (usual.zones.length ? usual.zones : Object.keys(list?.zones ?? {})).includes(main.zone) ? { country: usual.id, zone: main.zone } : undefined));
  const add = () => {
    const right = companyNameOf(name);
    setWrong(right === undefined);
    if (right === undefined || (part !== 'team' && !where)) return;
    onAct({
      at: 'add', path: PART_PATHS[part], method: 'POST', what: { id, name: right, ...(part === 'team' ? { above: above || null } : where) }, done: words.done.added(right),
      isDone: (is) => listOf(is, part).some((one) => one.id === id),
    });
  };
  return (
    <>
      {part === 'team' && now.teams.some(({ open }) => open) && <Controls><PartChoice label={words.above} search={words.search.team} value={above} of={optionsOf(now, 'team')} first={[{ value: '', name: words.noAbove }]} onChange={setAbove} /></Controls>}
      {part !== 'team' && !list && (number === undefined ? <Loading>{wording.loading}</Loading> : <WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong>)}
      {part !== 'team' && list && (where && !other
        ? <Rows><Item name={list.countries.find((one) => one.id === where.country)?.name ?? where.country} sub={where.zone && list.zones[where.zone]} action={<Button onClick={() => setOther(true)}>{words.otherCountry}</Button>} /></Rows>
        : <CountryPicker screen="parts" focus={other} done={words.useCountry} onChoose={(country, zone) => { setChosen({ country, ...(zone !== undefined && { zone }) }); setOther(false); }} />)}
      {(part === 'team' || (where && !other)) && <Form onSubmit={add}><Field kind="text" label={words.newName[part]} value={name} onChange={(one) => { setWrong(false); setName(one); }} /><Button submit label={words.add[part]}>{words.addIt}</Button></Form>}
      {wrong && <p role="alert">{words.wrongName}</p>}
    </>
  );
}

/** One of them: its name, for a team the one above it, and closing or opening it. */
export function OnePartView({ now, part, one, said, onAct, onNo }: ViewProps & { part: CompanyPart; one: Listed }) {
  const { list } = useCountries('parts');
  const path = `${PART_PATHS[part]}/${one.id}`;
  const act = (at: string, what: object, done: string, isDone: (is: Listed) => boolean, more: Partial<Act> = {}) => onAct({ at, path, method: 'PUT', what, done, isDone: (is) => { const found = listOf(is, part).find(({ id }) => id === one.id); return found !== undefined && isDone(found); }, ...more });
  const tell = (at: string) => <Told at={at} said={said} onNo={onNo} />;
  // The name at the top is that of the main legal company, which can be another one now.
  const then = part === 'legal-company' ? () => { void lookWho(); } : undefined;
  const sub = [one.open ? '' : words.isClosed, 'main' in one && one.main ? words.main : '', 'zone' in one ? words.zoneNow(list?.zones[one.zone] ?? one.zone, clockIn(one.zone, new Date())) : ''].filter(Boolean).join(' ');
  return (
    <Page title={one.name} {...(sub && { sub })}>
      <Section title={words.rename} sub={words.renameLine}>
        <NameForm key={one.name} label={words.rename} name={one.name} wrong={words.wrongName} onSave={(name) => act('name', { name }, words.done.changed, (is) => is.name === name, { then })} />
        {tell('name')}
      </Section>
      {part === 'team' && one.open && <Above key={`above ${'above' in one ? one.above : ''}`} now={now} one={one as ListedTeam} onSave={(above) => act('above', { above }, words.done.changed, (is) => ('above' in is ? is.above : undefined) === (above ?? undefined))} tell={tell('above')} />}
      {one.open
        ? <Closing now={now} part={part} one={one} tell={tell('open')} onClose={(to) => act('open', { open: false, ...to }, words.done.closed, (is) => !is.open, { then })} />
        : (
          <Section title={words.open} sub={words.closedLine}>
            <Controls><Button onClick={() => act('open', { open: true }, words.done.opened, (is) => is.open, { says: { closed: words.aboveClosed } })}>{words.open}</Button></Controls>
            {tell('open')}
          </Section>
        )}
      <Controls><Button {...linkTo(PART_ADDRESSES[part])}>{words.back[part]}</Button></Controls>
    </Page>
  );
}

function Above({ now, one, onSave, tell }: { now: Now; one: ListedTeam; onSave: (above: string | null) => void; tell: ReactNode }) {
  const [above, setAbove] = useState(one.above ?? '');
  return (
    <Section title={words.above}>
      <Controls>
        <PartChoice label={words.above} search={words.search.team} value={above} of={optionsOf(now, 'team')} first={[{ value: '', name: words.noAbove }]} onChange={setAbove} />
        <Button label={words.saveAbove} onClick={() => onSave(above || null)}>{words.save}</Button>
      </Controls>
      {tell}
    </Section>
  );
}

const NOWHERE = 'nowhere';
/** Closing one. Where its people go, and the teams under it, is asked first, and nothing is taken for granted. */
function Closing({ now, part, one, tell, onClose }: { now: Now; part: CompanyPart; one: Listed; tell: ReactNode; onClose: (to: { people?: string | null; teams?: string | null }) => void }) {
  const [people, setPeople] = useState('');
  const [teams, setTeams] = useState('');
  const [missing, setMissing] = useState(false);
  const under = part === 'team' ? now.teams.filter((is) => is.open && is.above === one.id).length : 0;
  const main = 'main' in one && one.main;
  const [asksPeople, asksTeams] = [one.people > 0 || main, under > 0];
  const others = optionsOf(now, part, one.id);
  const first = (which: 'place' | 'team' | undefined, none: string): Option[] => [{ value: '', name: words.notChosen }, ...(which ? [{ value: NOWHERE, name: none }] : [])];
  const meant = (value: string) => (value === NOWHERE ? null : value);
  const close = () => {
    const wrong = (asksPeople && !people) || (asksTeams && !teams);
    setMissing(wrong);
    if (!wrong) onClose({ ...(asksPeople && { people: meant(people) }), ...(asksTeams && { teams: meant(teams) }) });
  };
  if (part === 'legal-company' && !others.length) return <Section title={words.close[part]} sub={words.onlyOne}>{tell}</Section>;
  return (
    <Section title={words.close[part]} sub={words.closeLine}>
      {one.people > 0 && <p>{words.peopleGo(count(one.people), one.people === 1)}</p>}
      {main && <p>{words.mainGoes}</p>}
      {asksPeople && <Controls><PartChoice label={words.peopleTo} search={words.search[part]} value={people} of={others} first={first(part === 'legal-company' ? undefined : part, part === 'place' ? words.nowhere.place : words.nowhere.team)} onChange={(is) => { setMissing(false); setPeople(is); }} /></Controls>}
      {asksTeams && <p>{words.teamsGo(count(under), under === 1)}</p>}
      {asksTeams && <Controls><PartChoice label={words.teamsTo} search={words.search.team} value={teams} of={others} first={first('team', words.noAbove)} onChange={(is) => { setMissing(false); setTeams(is); }} /></Controls>}
      {missing && <p role="alert">{words.choose}</p>}
      <Controls><Button onClick={close}>{words.close[part]}</Button></Controls>
      {tell}
    </Section>
  );
}

// ── Who is where ──

export function WhoIsWhere({ id }: { id?: string }) {
  const { seen, said, change, forget } = useNow(true);
  const now = seen !== 'not there' ? seen?.now : undefined;
  const one = id === undefined ? undefined : now?.people.find((is) => is.id === id);
  useTabName(seen === 'not there' || (now && id !== undefined && !one) ? wording.notThere.name : now && (one?.name ?? words.who.name));
  if (!now) return <Waiting seen={seen} />;
  const props = { now, said, onAct: (act: Act) => { void change(act); }, onNo: forget };
  if (id === undefined) return <WhoView {...props} />;
  return one ? <PersonView {...props} one={one} /> : <NotThere />;
}

const several = (now: Now) => now.legalCompanies.filter(({ open }) => open).length > 1;

export function WhoView({ now }: ViewProps) {
  const nameOf = (list: { id: string; name: string }[], id?: string) => list.find((one) => one.id === id)?.name;
  const where = (one: BelongingPerson) => [several(now) && nameOf(now.legalCompanies, one.legalCompany), nameOf(now.places, one.place), nameOf(now.teams, one.team)].filter(Boolean).join(', ') || words.who.nowhere;
  return (
    <Page title={words.who.title} sub={words.who.line}>
      <LongList
        title={words.who.back} label={words.search.person} all={now.people} name={({ name }) => name} none={<Empty name={words.notFound}>{words.notFoundLine}</Empty>}
        row={(one) => <Item key={one.id} name={one.name} sub={where(one)} action={<Button label={words.changeOf(one.name)} {...linkTo(`${BELONGING_ADDRESS}/${one.id}`)}>{words.change}</Button>} />}
      />
      <Beside now={now} but="who" />
    </Page>
  );
}

export function PersonView({ now, one, said, onAct, onNo }: ViewProps & { one: BelongingPerson }) {
  const was = { legalCompany: one.legalCompany, place: one.place ?? '', team: one.team ?? '' };
  const [to, setTo] = useState(was);
  // What holds can be another one by now, such as after a press whose answer was lost.
  useEffect(() => { setTo(was); }, [was.legalCompany, was.place, was.team]);
  const save = () => {
    const sent: BelongingSent = { legalCompany: to.legalCompany, place: to.place || null, team: to.team || null };
    onAct({
      at: 'person', path: `${BELONGING_PATH}/${one.id}`, method: 'PUT', what: sent, done: words.done.changed,
      isDone: (is) => is.people.some(({ id, legalCompany, place, team }) => id === one.id && legalCompany === to.legalCompany && (place ?? '') === to.place && (team ?? '') === to.team),
    });
  };
  return (
    <Page title={one.name} sub={words.who.line}>
      {several(now) && <Controls><PartChoice label={words.who.legalCompany} search={words.search['legal-company']} value={to.legalCompany} of={optionsOf(now, 'legal-company')} first={[]} onChange={(legalCompany) => setTo({ ...to, legalCompany })} /></Controls>}
      <Controls><PartChoice label={words.who.place} search={words.search.place} value={to.place} of={optionsOf(now, 'place')} first={[{ value: '', name: words.nowhere.place }]} onChange={(place) => setTo({ ...to, place })} /></Controls>
      <Controls><PartChoice label={words.who.team} search={words.search.team} value={to.team} of={optionsOf(now, 'team')} first={[{ value: '', name: words.nowhere.team }]} onChange={(team) => setTo({ ...to, team })} /></Controls>
      <Controls><Button onClick={save}>{words.save}</Button></Controls>
      <Told at="person" said={said} onNo={onNo} />
      <Controls><Button {...linkTo(BELONGING_ADDRESS)}>{words.who.back}</Button></Controls>
    </Page>
  );
}
