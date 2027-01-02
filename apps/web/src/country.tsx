// Finding a country, and its time zone where it has several. It stands in the question of a new company, and in the settings.
import { COUNTRIES_PATH, isCountriesAnswer, language, wording, type CountriesAnswer, type Country } from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Empty, Field, Form, Item, Loading, Rows, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useState } from 'react';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';

const words = wording.setUp;
/** How long the page waits before it asks again while nobody answers, in milliseconds. */
const PAUSE = 3000;
/** So many are shown. Another letter brings the others. */
const SHOWN = 8;

let known: CountriesAnswer | undefined;
/** The list stays the same while the page is open, so it is asked for once. `number`: it did not come yet, and is asked for again. */
export function useCountries(screen: string): { list?: CountriesAnswer; number?: string } {
  const [seen, setSeen] = useState<{ list?: CountriesAnswer; number?: string }>({ list: known });
  useEffect(() => {
    if (known) return;
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(COUNTRIES_PATH, isCountriesAnswer, (fault) => { number = numberOf(fault, screen); });
      if (answer !== undefined && answer !== 'not there') known = answer;
      if (stopped) return;
      setSeen({ list: known, number: number ?? '' });
      if (!known) next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [screen]);
  return seen;
}

/** Small letters without their marks, so that "cote" finds "Côte". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The countries one of whose words begins this way, in the language of the app or in their own. Those whose whole name begins so come first. */
export function countriesLike(countries: Country[], typed: string): Country[] {
  const wanted = plain(typed);
  if (!wanted) return [];
  const rank = ({ id, name, own }: Country) => {
    const names = [plain(name), plain(own)];
    if (names.includes(wanted) || plain(id) === wanted) return 0;
    if (names.some((one) => one.startsWith(wanted))) return 1;
    return names.some((one) => ` ${one}`.includes(` ${wanted}`)) ? 2 : 3;
  };
  return countries.map((one) => ({ one, at: rank(one) })).filter(({ at }) => at < 3).sort((a, b) => a.at - b.at).map(({ one }) => one);
}

interface Props {
  screen: string;
  /** One types here at once. Not where it can appear while somebody types elsewhere. */
  focus?: boolean;
  /** The country that was chosen before. */
  before?: string;
  /** What the last press says. */
  onChoose: (country: string, zone: string | undefined) => void;
  /** The words of the press that ends it, where a time zone was chosen. */
  done: string;
}

/** Undefined: it cannot know. */
const deviceZone = (): string | undefined => { try { return new Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; } };

export function CountryPicker({ screen, focus = true, before, onChoose, done }: Props) {
  const { list, number } = useCountries(screen);
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState<Country>();
  const [zone, setZone] = useState('');
  const [wrong, setWrong] = useState(false);
  if (!list) return number === undefined ? <Loading>{wording.loading}</Loading> : <WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong>;

  const choose = (country: Country) => {
    setWrong(false);
    if (country.zones.length === 1) { onChoose(country.id, undefined); return; }
    const own = deviceZone();
    const zones = country.zones.length ? country.zones : Object.keys(list.zones);
    setZone(own !== undefined && zones.includes(own) ? own : '');
    setChosen(country);
  };
  if (chosen) {
    const zones = (chosen.zones.length ? chosen.zones : Object.keys(list.zones)).map((id) => ({ value: id, name: list.zones[id] ?? id })).sort((a, b) => a.name.localeCompare(b.name, language.code));
    return (
      <>
        <p role="status">{words.chosen(chosen.name)} {chosen.zones.length ? words.zoneLine(chosen.name) : words.zoneAny}</p>
        <Form onSubmit={() => { if (zone) onChoose(chosen.id, zone); else setWrong(true); }}>
          <Choice label={words.field.zone} value={zone} onChange={(one) => { setWrong(false); setZone(one); }} of={[{ value: '', name: words.choose }, ...zones]} />
          <Button kind="primary" submit>{done}</Button>
          <Button onClick={() => { setChosen(undefined); setWrong(false); }}>{words.other}</Button>
        </Form>
        {wrong && <p role="alert">{words.zoneAny}</p>}
      </>
    );
  }
  const found = countriesLike(list.countries, typed);
  const was = list.countries.find(({ id }) => id === before);
  return (
    <>
      {was && <p>{words.chosen(was.name)}</p>}
      <Form onSubmit={() => { const [first, second] = found; if (first && (!second || [plain(first.name), plain(first.own)].includes(plain(typed)))) choose(first); else setWrong(true); }}>
        <Field kind="search" label={words.field.search} value={typed} focus={focus} onChange={(one) => { setWrong(false); setTyped(one); }} />
      </Form>
      {wrong && found.length > 0 && <p role="alert">{words.wrongCountry}</p>}
      <div role="status">
        {!typed.trim() && <p>{words.begin}</p>}
        {typed.trim() && !found.length && <Empty name={words.notFound}>{words.notFoundLine}</Empty>}
        {found.length > SHOWN && <p>{words.more((found.length - SHOWN).toLocaleString(language.code))}</p>}
      </div>
      {found.length > 0 && (
        <Rows>
          {found.slice(0, SHOWN).map((one) => <Item key={one.id} name={one.name} action={<Button label={words.chooseOf(one.name)} onClick={() => choose(one)}>{words.choose}</Button>} />)}
        </Rows>
      )}
      {was && <Controls><Button onClick={() => choose(was)}>{wording.settings.keepCountry}</Button></Controls>}
    </>
  );
}
