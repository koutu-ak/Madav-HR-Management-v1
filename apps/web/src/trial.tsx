// The trial version: the quiet line on every screen, and the page that says who one can sign in as and which day it is: docs/reference/online.md.
import {
  COMPANY_ADDRESS, invitedAddressOf, isInvitedAnswer, isTrialAnswer, language, LOG_ADDRESS, TRIAL_ADDRESS, TRIAL_DAY_PATH, TRIAL_DAYS, TRIAL_INVITATION_PATH, TRIAL_MARK, TRIAL_PATH, TRIAL_EMAILS_ADDRESS, wording, type TrialAnswer,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Field, Form, Loading, Page, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useCallback, useEffect, useState } from 'react';
import { linkTo } from './address.ts';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { WATCH_ADDRESS } from './places.ts';
import { startAs } from './sign-in.tsx';

const words = wording.trial;
/** How long the page waits before it asks again while the records are away, in milliseconds. */
const PAUSE = 3000;
const DAY = 86_400_000;

/** Whether the server has handed this page out as the trial version. */
export const isTrial = (): boolean => document.querySelector(`meta[name="${TRIAL_MARK}"]`) !== null;

interface Trial {
  /** How it is. Undefined: not known yet. */
  answer?: TrialAnswer;
  number?: string;
  /** Changes something. `failed`: that did not work. */
  change(path: string, what: object): Promise<void>;
  failed?: boolean;
}

/** Asks anew with each page that is opened, because somebody else can move the day. */
export function useTrial(address: string): Trial {
  const [seen, setSeen] = useState<Pick<Trial, 'answer' | 'number' | 'failed'>>({});
  const ask = useCallback(async (path: string, how?: RequestInit) => {
    let number: string | undefined;
    const answer = await askServer(path, isTrialAnswer, (fault) => { number = numberOf(fault, 'app'); }, how);
    return { answer: answer === undefined || answer === 'not there' ? { state: 'away' as const } : answer, number };
  }, []);
  useEffect(() => {
    if (!isTrial()) return;
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const now = await ask(TRIAL_PATH);
      if (stopped) return;
      setSeen(now);
      if (now.answer.state === 'away') next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [ask, address]);
  const change = useCallback(async (path: string, what: object) => {
    const { answer, number } = await ask(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });
    // When it did not work, what was shown stays, and it is said.
    setSeen((before) => (answer.state === 'trial' ? { answer } : { answer: before.answer, number, failed: true }));
  }, [ask]);
  return { ...seen, change };
}

const written = (day: Date) => day.toLocaleDateString(language.code, { dateStyle: 'long' });

/** By how many days a day, as the field gives it, is ahead of today. Undefined: it is none that can be chosen. */
export function aheadOf(day: string, { now, ahead }: { now: string; ahead: number }): number | undefined {
  const [, year, month, date] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day) ?? [];
  const today = new Date(Date.parse(now) - ahead * DAY);
  // Both as days of the calendar, so that an hour of summer time makes no day more or less.
  const days = Math.round((Date.UTC(Number(year), Number(month) - 1, Number(date)) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY);
  return days >= 0 && days <= TRIAL_DAYS ? days : undefined;
}

/** The quiet line on every screen of the trial version. */
export function TrialLine({ answer, here }: { answer?: TrialAnswer; here: boolean }) {
  const moved = answer?.state === 'trial' && answer.ahead > 0 ? ` ${words.day(written(new Date(answer.now)))}` : '';
  return <>{words.line}{moved}{!here && <> <a {...linkTo(TRIAL_ADDRESS)}>{words.open}</a></>}</>;
}

/** Invites a made-up company. Its email stands on the page of the trial emails. */
function Invite() {
  const [address, setAddress] = useState('');
  const [said, setSaid] = useState<{ words: string; bad?: boolean; number?: string }>();
  const send = async () => {
    const to = invitedAddressOf({ address });
    if (to === undefined) { setSaid({ words: wording.signIn.noAddress, bad: true }); return; }
    setSaid(undefined);
    let number: string | undefined;
    const answer = await askServer(TRIAL_INVITATION_PATH, isInvitedAnswer, (fault) => { number = numberOf(fault, 'app'); }, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: to }) });
    setSaid(answer !== undefined && answer !== 'not there' && answer.state === 'invited' ? { words: words.invited(to) } : { words: words.notDone, bad: true, number });
  };
  return (
    <Section title={words.invite} sub={words.inviteLine}>
      <Form onSubmit={() => { void send(); }}><Field kind="email" label={words.inviteTo} value={address} onChange={setAddress} /><Button submit>{words.inviteSend}</Button></Form>
      {said && (said.bad ? <div role="alert"><WentWrong more={said.number && wording.fault.number(said.number)}>{said.words}</WentWrong></div> : <p role="status">{said.words}</p>)}
    </Section>
  );
}

export function TrialPage({ answer, number, failed, change }: Trial) {
  const [day, setDay] = useState('');
  const [wrong, setWrong] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const [notOut, setNotOut] = useState<string>();
  if (!answer) return <Page live><Loading>{wording.loading}</Loading></Page>;
  if (answer.state === 'away') return <Page live title={wording.away.title}><WentWrong trying more={number && wording.fault.number(number)}>{wording.away.line}</WentWrong></Page>;
  const me = answer.people.find(({ id }) => id === answer.me);
  const person = answer.people.find(({ id }) => id === (chosen ?? answer.me));
  const start = async (address: string) => { setNotOut(undefined); setNotOut((await startAs(address)).number); };
  const now = written(new Date(answer.now));
  const move = () => {
    const ahead = aheadOf(day, answer);
    setWrong(ahead === undefined);
    if (ahead === undefined) return;
    setDay('');
    void change(TRIAL_DAY_PATH, { ahead });
  };
  const back = () => { setDay(''); setWrong(false); void change(TRIAL_DAY_PATH, { ahead: 0 }); };
  return (
    <Page title={words.title} sub={words.sub}>
      {failed && <WentWrong more={number && wording.fault.number(number)}>{words.notDone}</WentWrong>}
      <Section title={words.who} sub={words.whoLine}>
        <Controls>
          <Choice
            label={words.person} value={person?.id ?? ''} onChange={setChosen}
            of={[{ value: '', name: words.nobody }, ...answer.people.map(({ id, name, company }) => ({ value: id, name: words.personOf(name, company.name) }))]}
          />
          {person?.address && person !== me && <Button onClick={() => { void start(person.address ?? ''); }}>{words.signIn}</Button>}
        </Controls>
        {person?.address && person !== me && <p>{words.address(person.name, person.address)}</p>}
        {me && <p>{words.of(me.company.name)}</p>}
        {notOut !== undefined && <WentWrong more={notOut && wording.fault.number(notOut)}>{words.notDone}</WentWrong>}
      </Section>
      <Invite />
      <Section title={words.pages}>
        <Controls>
          {me && <Button {...linkTo(`${COMPANY_ADDRESS}/${me.company.id}`)}>{words.company}</Button>}
          {me && <Button {...linkTo(LOG_ADDRESS)}>{words.log}</Button>}
          <Button {...linkTo(TRIAL_EMAILS_ADDRESS)}>{words.emails}</Button>
          {me && <Button {...linkTo(WATCH_ADDRESS)}>{words.watch}</Button>}
        </Controls>
        {me && <p>{words.logLine}</p>}
      </Section>
      <Section title={words.dayTitle} sub={words.dayLine}>
        <p>{answer.ahead ? words.ahead(now, answer.ahead.toLocaleString(language.code), answer.ahead === 1) : words.today(now)}</p>
        <Controls>
          <Field label={words.goTo} kind="date" value={day} onChange={setDay} />
          <Button onClick={move}>{words.move}</Button>
          {answer.ahead > 0 && <Button onClick={back}>{words.back}</Button>}
        </Controls>
        {wrong && <p role="alert">{words.wrongDay}</p>}
      </Section>
    </Page>
  );
}
