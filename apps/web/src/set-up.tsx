// Setting up a company: the page an invitation leads to, and the three questions. How it holds together: docs/reference/setting-up.md.
import {
  companyNameOf, companySizes, INVITATION_PATH, invitationKeyOf, isInvitationAnswer, isSetUpAnswer, SET_UP_PATH, setUpQuestions, TRIAL_ADDRESS, wording,
  type CompanySize, type InvitationAnswer, type SetUpAnswer, type SetUpAnswers, type SetUpQuestion, type SetUpSent, type WhoAnswer,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Field, Form, Loading, Page, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { linkTo, open } from './address.ts';
import { askServer } from './ask.ts';
import { CountryPicker } from './country.tsx';
import { numberOf } from './faults.ts';
import { press } from './press.ts';
import { SignIn } from './sign-in.tsx';
import { isTrial } from './trial.tsx';
import { cameIn, lookWho, signOut } from './who.ts';

const words = wording.setUp;
const PAUSE = 3000;

/** The key behind "#" in the address. It stays there, so that the page can be loaded again, and no browser sends it along. */
const keyNow = () => invitationKeyOf(location.hash);
function useKey(): string | undefined {
  const [key, setKey] = useState(keyNow);
  useEffect(() => {
    const look = () => setKey(keyNow());
    addEventListener('hashchange', look);
    return () => removeEventListener('hashchange', look);
  }, []);
  return key;
}

/** What is at /set-up, for whoever comes. */
export function SetUpPage({ who }: { who: WhoAnswer }) {
  const key = useKey();
  const [seen, setSeen] = useState<{ key?: string; answer?: InvitationAnswer; number?: string }>({});
  const [turn, setTurn] = useState(0);
  const [failed, setFailed] = useState<string>();
  const signedIn = who.state === 'signed-in' ? who : undefined;
  useEffect(() => {
    if (key === undefined) return;
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(INVITATION_PATH, isInvitationAnswer, (fault) => { number = numberOf(fault, 'set-up'); }, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ invitation: key }) });
      if (stopped) return;
      // Taken up just now: the page has to know that there is something to set up.
      if (answer !== undefined && answer !== 'not there' && answer.state === 'yours') await lookWho();
      if (stopped) return;
      setSeen({ key, answer: answer === undefined || answer === 'not there' ? { state: 'away' } : answer, number });
      if (answer === undefined || answer === 'not there' || answer.state === 'away') next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, [key, turn]);

  const answer = key === undefined ? { state: signedIn?.setsUp ? 'yours' as const : 'none' as const } : seen.key === key ? seen.answer : undefined;
  if (!answer) return <Page live><Loading>{wording.loading}</Loading></Page>;
  switch (answer.state) {
    case 'away': return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
    case 'waits': return <Page title={words.title} sub={words.waits(String(answer.seconds), answer.seconds === 1)}><Button onClick={() => { setSeen({}); setTurn((one) => one + 1); }}>{words.again}</Button></Page>;
    case 'holds': {
      if (!signedIn) return key === undefined ? null : <SignIn key={key} invitation={{ key, address: answer.address }} {...(who.state === 'nobody' && who.trialEmails && { trialEmails: true as const })} />;
      const goOn = async () => { setFailed(undefined); setFailed((await signOut(false)).number); };
      return (
        <Page title={words.title} sub={words.somebodyElse(answer.address)}>
          <Button kind="primary" onClick={() => { void goOn(); }}>{words.goOn}</Button>
          {failed !== undefined && <div role="alert"><WentWrong more={failed && wording.fault.number(failed)}>{wording.signIn.notDone}</WentWrong></div>}
        </Page>
      );
    }
    case 'yours': return signedIn?.companies.length ? <HaveOne /> : <Questions />;
    case 'used': return <Used signedIn={signedIn !== undefined} />;
    default: return <NoInvitation signedIn={signedIn !== undefined} />;
  }
}

/** The friendly page for whoever has no invitation, or one that is over. */
export function NoInvitation({ signedIn }: { signedIn: boolean }) {
  return (
    <Page title={words.noneTitle} sub={words.noneLine}>
      <Section title={words.how} sub={words.howLine}>{typeof document !== 'undefined' && isTrial() && <Controls><Button {...linkTo(TRIAL_ADDRESS)}>{wording.trial.invite}</Button></Controls>}</Section>
      <Section title={words.old} sub={words.oldLine}>{null}</Section>
      <Section title={words.here} sub={signedIn ? undefined : words.hereLine}><Controls><Button {...linkTo('/')}>{signedIn ? words.done : wording.signIn.name}</Button></Controls></Section>
    </Page>
  );
}
const Used = ({ signedIn }: { signedIn: boolean }) => (
  <Page title={words.usedTitle} sub={signedIn ? undefined : words.usedLine}><Button kind="primary" {...linkTo('/')}>{signedIn ? words.done : wording.signIn.name}</Button></Page>
);

/** Somebody with a company was invited once more. They are led to the one they have, and can set up another one. */
function HaveOne() {
  const [another, setAnother] = useState(false);
  if (another) return <Questions />;
  return <Page title={words.haveOne} sub={words.haveOneLine}><Controls><Button kind="primary" {...linkTo('/')}>{words.done}</Button><Button onClick={() => setAnother(true)}>{words.another}</Button></Controls></Page>;
}

type Said = { words: string; number?: string; /** The page asks what holds. */ trying?: true };

/** The questions, one after the other. The server knows which comes next, so it goes on there on any device. */
export function Questions() {
  const [seen, setSeen] = useState<{ answer?: Extract<SetUpAnswer, { state: 'question' }>; number?: string }>({});
  /** The question somebody went back to. */
  const [back, setBack] = useState<SetUpQuestion>();
  const [said, setSaid] = useState<Said>();
  const busy = useRef(false);
  const made = async () => { await cameIn(); open('/'); };
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(SET_UP_PATH, isSetUpAnswer, (fault) => { number = numberOf(fault, 'set-up'); });
      if (stopped || answer === 'not there') return;   // somebody was quicker in another window, and the page learns that by itself
      if (answer?.state === 'question') { setSeen({ answer }); return; }
      setSeen({ number: number ?? '' });
      next = setTimeout(look, PAUSE);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, []);
  const give = async (sent: SetUpSent) => {
    // Pressed twice at once, it is sent once.
    if (busy.current) return;
    busy.current = true;
    setSaid(undefined);
    // After the last question there is nothing to answer any more, and the server says "not there". Before that, what was answered stands there.
    let now: SetUpAnswer | 'not there' | undefined;
    const came = await press({
      path: SET_UP_PATH, method: 'PUT', what: sent, isAnswer: isSetUpAnswer, screen: 'set-up', 
      // Once the company is there, the page can learn it by itself and take the questions away. They are led into it all the same.
      goesOn: () => here.current || now === 'not there', doubt: () => setSaid({ words: words.inDoubt, trying: true }),
      look: async () => { now = await askServer(SET_UP_PATH, isSetUpAnswer, (fault) => { numberOf(fault, 'set-up'); }); return now === 'not there' || now?.state === 'question' ? now : undefined; },
      // With a second invitation the questions of the next company stand there instead.
      isDone: (is) => is === 'not there' || (is.state === 'question' && ('size' in sent ? is.answers.name !== seen.answer?.answers.name : Object.entries(sent).every(([name, one]) => is.answers[name as keyof SetUpAnswers] === one))),
    });
    busy.current = false;
    if (!came) return;
    const { number } = came;
    if ('found' in came && (now === 'not there' || (came.found === 'done' && 'size' in sent))) { await made(); return; }
    const answer = 'answer' in came ? came.answer : came.found === 'done' && now !== 'not there' ? now : undefined;
    if (answer === 'not there') return;
    // Made here, or somewhere else a moment ago: either way the page looks where they are now.
    if (answer?.state === 'made' || answer?.state === 'nothing') { await made(); return; }
    if (answer?.state !== 'question') { setSaid({ words: words.notDone, number }); return; }
    setBack(undefined);
    setSeen({ answer });
  };
  if (!seen.answer) return seen.number === undefined ? <Page live><Loading>{wording.loading}</Loading></Page> : <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
  const question = back ?? seen.answer.question;
  const before = setUpQuestions[setUpQuestions.indexOf(question) - 1];
  return <QuestionView key={question} question={question} answers={seen.answer.answers} said={said} onGive={(sent) => { void give(sent); }} {...(before && { onBack: () => { setSaid(undefined); setBack(before); } })} />;
}

interface ViewProps { question: SetUpQuestion; answers: SetUpAnswers; said?: Said; onGive: (sent: SetUpSent) => void; onBack?: () => void }

export function QuestionView({ question, answers, said, onGive, onBack }: ViewProps) {
  const [name, setName] = useState(answers.name ?? '');
  const [size, setSize] = useState(answers.size ?? '');
  const [wrong, setWrong] = useState<string>();
  const back = onBack && <Button onClick={onBack}>{words.back}</Button>;
  const giveName = () => { const right = companyNameOf(name); if (right === undefined) setWrong(words.wrongName); else { setWrong(undefined); onGive({ name: right }); } };
  const giveSize = () => { if (size) { setWrong(undefined); onGive({ size: size as CompanySize }); } else setWrong(words.question.size); };
  const asks: Record<SetUpQuestion, () => ReactNode> = {
    name: () => <><p>{words.nameLine}</p><Form onSubmit={giveName}><Field kind="text" label={words.field.name} value={name} focus onChange={setName} /><Button kind="primary" submit>{words.next}</Button></Form></>,
    country: () => <><p>{words.countryLine}</p><CountryPicker screen="set-up" before={answers.country} done={words.next} onChoose={(country, zone) => onGive({ country, ...(zone !== undefined && { zone }) })} />{back && <Controls>{back}</Controls>}</>,
    size: () => (
      <>
        <p>{words.sizeLine}</p>
        <Form onSubmit={giveSize}>
          <Choice label={words.field.size} value={size} onChange={setSize} of={[{ value: '', name: words.choose }, ...companySizes.map((one) => ({ value: one, name: words.size[one] }))]} />
          <Button kind="primary" submit>{words.done}</Button>
          {back}
        </Form>
      </>
    ),
  };
  return (
    <Page title={words.question[question]} sub={words.step(String(setUpQuestions.indexOf(question) + 1), String(setUpQuestions.length))}>
      {asks[question]()}
      {wrong && <p role="alert">{wrong}</p>}
      {said && <div role="alert"><WentWrong trying={said.trying} more={said.number && wording.fault.number(said.number)}>{said.words}</WentWrong></div>}
    </Page>
  );
}
