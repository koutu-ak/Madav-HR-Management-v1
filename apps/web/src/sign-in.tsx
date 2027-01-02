import {
  askedAddressOf, codeOf, isAskedCodeAnswer, isTriedCodeAnswer, SIGN_IN_CODE_PATH, SET_UP_ADDRESS, SETTINGS_ADDRESS, SIGN_IN_PATH, TRIAL_EMAILS_ADDRESS, wording, type WhoAnswer,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Field, Form, Item, Page, Rows, Section, WentWrong } from '@madav-hr-management-v1/ui';
import { useEffect, useRef, useState } from 'react';
import { linkTo, open } from './address.ts';
import { askServer } from './ask.ts';
import { numberOf } from './faults.ts';
import { chooseCompany, isSignedIn, lookWho, signOut } from './who.ts';

const words = wording.signIn;
const json = (what: object): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(what) });

/** The address the last code was asked for, and from when on a new one can be. It stays while somebody looks for the code on another page. */
let last: { address: string; again: number } | undefined;
/** An address that stands in the field already. */
let begin = '';

/** In the trial version: signs out whoever is there, and opens the sign-in with this address. */
export async function startAs(address: string): Promise<{ number?: string }> {
  const done = isSignedIn() ? await signOut(false) : {};
  if (done.number !== undefined) return done;
  last = undefined;
  begin = address;
  open('/');
  return {};
}

/** What is said of the last press. `bad`: it did not work, so it is read aloud at once. */
type Said = { words: string; bad: boolean; number?: string };

/** The page whoever is not signed in gets in the place of every screen: first the address, then the code. */
export function SignIn({ asked, trialEmails, invitation }: Omit<Extract<WhoAnswer, { state: 'nobody' }>, 'state'> & { /** They came with this one, and sign in with its address. */ invitation?: { key: string; address: string } }) {
  const [step, setStep] = useState<'address' | 'code'>((invitation ? last?.address === invitation.address : (asked || last) && !begin) ? 'code' : 'address');
  const [address, setAddress] = useState(invitation?.address ?? (begin || (last?.address ?? '')));
  const [said, setSaid] = useState<Said>();
  /** Whether this is a device of their own. Nobody has to say it twice. */
  const [own, setOwn] = useState(false);
  /** The field for the code begins anew with each answer. */
  const [turn, setTurn] = useState(0);
  const busy = useRef(false);
  useEffect(() => { begin = ''; }, []);

  /** One press after the other. What cannot be done now is said with its number. */
  const once = async (work: (heard: Parameters<typeof askServer>[2]) => Promise<Said | undefined>) => {
    if (busy.current) return;
    busy.current = true;
    setSaid(undefined);
    let number: string | undefined;
    const now = await work((fault) => { number = numberOf(fault, 'sign-in'); });
    busy.current = false;
    setSaid(now?.bad && number ? { ...now, number } : now);
  };
  const ask = (typed: string, anew = false) => once(async (heard) => {
    const plain = askedAddressOf({ address: typed });
    if (plain === undefined) return { words: words.noAddress, bad: true };
    const answer = await askServer(SIGN_IN_CODE_PATH, isAskedCodeAnswer, heard, json({ address: plain, ...(invitation && { invitation: invitation.key }) }));
    if (answer === 'not there' || answer === undefined || answer.state === 'away') return { words: words.notDone, bad: true };
    if (answer.state === 'waits') return { words: words.waits(String(answer.minutes), answer.minutes === 1), bad: true };
    last = { address: plain, again: Date.now() + answer.again * 1000 };
    setAddress(plain);
    setStep('code');
    setTurn((one) => one + 1);
    return answer.before ? { words: words.stillHolds, bad: false } : anew ? { words: words.sentAgain, bad: false } : undefined;
  });
  const enter = (code: string) => once(async (heard) => {
    const digits = codeOf(code);
    if (digits === undefined) return { words: words.noCode, bad: true };
    const answer = await askServer(SIGN_IN_PATH, isTriedCodeAnswer, heard, json({ code: digits, own }));
    if (answer === 'not there' || answer === undefined || answer.state === 'away') return { words: words.notDone, bad: true };
    if (answer.state === 'signed-in') {
      last = undefined;
      await lookWho();
      return undefined;
    }
    setTurn((one) => one + 1);
    if (answer.state === 'second') return { words: words.second, bad: false };
    if (answer.state === 'wrong') return { words: words.wrong, bad: true };
    if (last) last.again = 0;
    if (answer.state !== 'waits') return { words: words.over, bad: true };
    last = undefined;
    setStep('address');
    return { words: words.waits(String(answer.minutes), answer.minutes === 1), bad: true };
  });
  const other = () => { setSaid(undefined); setStep('address'); };

  if (step === 'address' && invitation) return <Page title={wording.setUp.title} sub={wording.setUp.for(invitation.address)}><Button kind="primary" onClick={() => { void ask(invitation.address); }}>{wording.setUp.ask}</Button><Told said={said} /></Page>;
  return step === 'address'
    ? <AddressStep address={address} said={said} onChange={setAddress} onAsk={() => { void ask(address); }} />
    : <CodeStep key={turn} address={last?.address} again={last?.again} said={said} own={own} trialEmails={trialEmails} onOwn={setOwn} onEnter={(code) => { void enter(code); }} onAgain={() => { if (last) void ask(last.address, true); else other(); }} onOther={other} />;
}

const Told = ({ said }: { said?: Said }) => said && (said.bad ? <div role="alert"><WentWrong more={said.number && wording.fault.number(said.number)}>{said.words}</WentWrong></div> : <p role="status">{said.words}</p>);

export function AddressStep({ address, said, onChange, onAsk }: { address: string; said?: Said; onChange: (address: string) => void; onAsk: () => void }) {
  return (
    <Page title={words.title} sub={words.sub}>
      <Form onSubmit={onAsk}>
        <Field label={words.address} kind="email" value={address} onChange={onChange} />
        <Button kind="primary" submit>{words.ask}</Button>
      </Form>
      <Told said={said} />
      <Section title={words.newHere} sub={words.newHereLine}><Controls><Button {...linkTo(SET_UP_ADDRESS)}>{wording.setUp.name}</Button></Controls></Section>
    </Page>
  );
}

interface CodeProps {
  /** Undefined: the page was loaded anew meanwhile, and does not know it any more. */
  address?: string;
  again?: number;
  said?: Said;
  own: boolean;
  trialEmails?: boolean;
  onOwn: (own: boolean) => void;
  onEnter: (code: string) => void;
  onAgain: () => void;
  onOther: () => void;
}

export function CodeStep({ address, again = 0, said, own, trialEmails, onOwn, onEnter, onAgain, onOther }: CodeProps) {
  const [code, setCode] = useState('');
  const left = useSeconds(again);
  return (
    <Page title={words.codeTitle} sub={`${address === undefined ? words.sentBefore : words.sent(address)} ${words.sentLine}`}>
      <Told said={said} />
      <Form onSubmit={() => onEnter(code)}>
        <Field label={words.code} kind="code" value={code} focus onChange={setCode} />
        <Choice label={words.stay} value={own ? 'own' : ''} of={[{ value: '', name: words.stays }, { value: 'own', name: words.staysOwn }]} onChange={(value) => onOwn(value === 'own')} />
        <Button kind="primary" submit>{words.enter}</Button>
      </Form>
      {trialEmails && <Controls><Button {...linkTo(TRIAL_EMAILS_ADDRESS)}>{words.trialEmails}</Button></Controls>}
      <Section title={words.nothing} sub={words.nothingLine}>
        {left > 0 && <p>{words.againIn(String(left), left === 1)}</p>}
        <Controls>
          {left <= 0 && <Button onClick={onAgain}>{words.again}</Button>}
          <Button onClick={onOther}>{words.other}</Button>
        </Controls>
      </Section>
    </Page>
  );
}

/** How many seconds are left until then. */
function useSeconds(until: number): number {
  const leftNow = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const [left, setLeft] = useState(leftNow);
  useEffect(() => {
    setLeft(leftNow());
    const clock = setInterval(() => { const now = leftNow(); setLeft(now); if (!now) clearInterval(clock); }, 1000);
    return () => clearInterval(clock);
  }, [until]);
  return left;
}

type SignedIn = Extract<WhoAnswer, { state: 'signed-in' }>;

/** The rows of somebody's companies, each with the press that goes there. */
function Companies({ company, companies, onFailed }: Pick<SignedIn, 'company' | 'companies'> & { onFailed: (number: string | undefined) => void }) {
  const go = async (id: string) => { onFailed(undefined); const { number } = await chooseCompany(id); onFailed(number); if (number === undefined) open('/'); };
  return (
    <Rows>
      {companies.map(({ id, name }) => (id === company?.id
        ? <Item key={id} state="ok" name={name} sub={wording.account.here} />
        : <Item key={id} name={name} action={<Button label={words.enterCompanyOf(name)} onClick={() => { void go(id); }}>{words.enterCompany}</Button>} />))}
    </Rows>
  );
}
const NotDone = ({ number }: { number?: string }) => number !== undefined && <div role="alert"><WentWrong more={number && wording.fault.number(number)}>{words.notDone}</WentWrong></div>;

/** Somebody works for several companies, and is in none of them yet. */
export function ChooseCompany({ companies }: Pick<SignedIn, 'companies'>) {
  const [failed, setFailed] = useState<string>();
  return <Page title={words.choose} sub={words.chooseLine}><NotDone number={failed} /><Companies companies={companies} onFailed={setFailed} /></Page>;
}

/** Who is signed in, their companies, and the ways out. */
export function Account({ name, company, companies, first }: SignedIn) {
  const [failed, setFailed] = useState<string>();
  const out = async (everywhere: boolean) => { setFailed(undefined); const { number } = await signOut(everywhere); setFailed(number); if (number === undefined) open('/'); };
  const { title, as, outTitle, outLine, out: here, everywhere, companies: theirs, companiesLine } = wording.account;
  return (
    <Page title={title} sub={name !== undefined && company ? as(name, company.name) : undefined}>
      <NotDone number={failed} />
      {companies.length > 1 && <Section title={theirs} sub={companiesLine}><Companies company={company} companies={companies} onFailed={setFailed} /></Section>}
      {first && <Section title={wording.settings.title} sub={wording.settings.line}><Controls><Button {...linkTo(SETTINGS_ADDRESS)}>{wording.next.settings}</Button></Controls></Section>}
      <Section title={outTitle} sub={outLine}>
        <Controls>
          <Button onClick={() => { void out(false); }}>{here}</Button>
          <Button onClick={() => { void out(true); }}>{everywhere}</Button>
        </Controls>
      </Section>
    </Page>
  );
}
