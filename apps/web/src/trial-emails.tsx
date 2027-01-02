import {
  EMAIL_LOGO, isTestEmailAnswer, isTrialEmailsAnswer, language, TRIAL_EMAILS, TRIAL_EMAILS_PATH, wording,
  type EmailState, type TrialEmail, type TrialEmailsAnswer,
} from '@madav-hr-management-v1/shared';
import { Button, Choice, Controls, Empty, Item, Loading, Page, PlainText, Preview, Rows, Section, WentWrong, type Face, type State } from '@madav-hr-management-v1/ui';
import { useEffect, useRef, useState } from 'react';
import wordmark from '../../../design/house-theme/logos/wordmark.png';
import { askServer } from './ask.ts';
import { useFace } from './face.ts';
import { numberOf } from './faults.ts';
import { NotThere } from './not-there.tsx';

const words = wording.trialEmails;
/** How often it looks again, in milliseconds. */
const AGAIN = 2000;

type Shown = Extract<TrialEmailsAnswer, { state: 'emails' }>;
type Seen = { shown?: Shown; number?: string } | 'not there';
/** What became of the press. */
type Asked = { state: 'asked' | 'unknown'; number?: string };

/** The page for trial emails: every one as it would look, and who it would have gone to. The server answers it only while its setting is on. */
export function TrialEmails() {
  const [seen, setSeen] = useState<Seen>();
  const [asked, setAsked] = useState<Asked>();
  const asking = useRef(false);
  const face = useFace();
  useEffect(() => {
    let stopped = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      let number: string | undefined;
      const answer = await askServer(TRIAL_EMAILS_PATH, isTrialEmailsAnswer, (fault) => { number = numberOf(fault, 'trial-emails'); });
      if (stopped) return;
      setSeen(answer === 'not there' ? answer : { shown: answer?.state === 'emails' ? answer : undefined, number });
      if (answer !== 'not there') next = setTimeout(look, AGAIN);
    };
    void look();
    return () => { stopped = true; clearTimeout(next); };
  }, []);
  const ask = async () => {
    // Pressed twice at once, it is asked for once.
    if (asking.current) return;
    asking.current = true;
    setAsked(undefined);
    let number: string | undefined;
    const answer = await askServer(TRIAL_EMAILS_PATH, isTestEmailAnswer, (fault) => { number = numberOf(fault, 'trial-emails'); }, { method: 'POST' });
    asking.current = false;
    setAsked({ state: answer !== 'not there' && answer?.state === 'asked' ? 'asked' : 'unknown', number });
  };
  useEffect(() => { if (seen) document.title = wording.tab(seen === 'not there' ? wording.notThere.name : words.name); }, [seen]);
  if (!seen) return <Page><Loading>{wording.loading}</Loading></Page>;
  if (seen === 'not there') return <NotThere />;
  if (!seen.shown) return <Page live title={wording.away.title}><WentWrong trying more={seen.number && wording.fault.number(seen.number)}>{wording.away.line}</WentWrong></Page>;
  return <TrialEmailsView {...seen.shown} face={face} asked={asked} onAsk={() => { void ask(); }} />;
}

export function TrialEmailsView({ emails, waiting, face, asked, onAsk }: Shown & { face: Face; asked?: Asked; onAsk: () => void }) {
  /** The one somebody has chosen. Without a choice it is the newest. */
  const [chosen, setChosen] = useState<string>();
  const [plain, setPlain] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const one = emails.find(({ mark }) => mark === chosen) ?? emails.find(({ content }) => content);
  const show = (mark: string) => {
    setChosen(mark);
    // The email stands above the list, and the list can be long.
    top.current?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <Page title={words.title} sub={words.line}>
      <Controls><Button onClick={onAsk}>{words.ask}</Button></Controls>
      {asked?.state === 'asked' && <p role="status">{words.asked}</p>}
      {asked?.state === 'unknown' && <WentWrong more={asked.number && wording.fault.number(asked.number)}>{words.unknown}</WentWrong>}
      {one?.content && (
        <div ref={top}>
          <Section title={one.content.subject} sub={words.shownLine(one.to, time(one.asked))}>
            <Controls>
              <Choice label={words.form} value={plain ? 'plain' : 'look'} of={[{ value: 'look', name: words.look }, { value: 'plain', name: words.plain }]} onChange={(form) => setPlain(form === 'plain')} />
            </Controls>
            {plain ? <PlainText>{one.content.text}</PlainText> : <Preview name={words.shown} html={asSeen(one.content.html, face)} />}
          </Section>
        </div>
      )}
      <Section title={words.list} sub={`${words.listLine(count(TRIAL_EMAILS))}${waiting ? ` ${words.waiting(count(waiting), waiting === 1)}` : ''}`}>
        {emails.length ? <Rows>{emails.map((email) => <Row key={email.mark} {...email} onShow={show} />)}</Rows> : <Empty name={words.none}>{words.noneLine}</Empty>}
      </Section>
    </Page>
  );
}

const states: Record<EmailState, State> = { waiting: 'unknown', sent: 'ok', 'no-such-address': 'bad', 'given-up': 'bad', 'in-doubt': 'warn' };

function Row({ mark, to, asked, state, content, onShow }: TrialEmail & { onShow: (mark: string) => void }) {
  return (
    <Item
      state={states[state]}
      name={content?.subject ?? words.noContent}
      sub={<>{words.to(to, time(asked))} {words.state[state]}</>}
      action={content && <Button label={words.openOf(content.subject, to)} onClick={() => onShow(mark)}>{words.open}</Button>}
    />
  );
}

/**
 * The email as its reader sees it in the face this page has now. A program for emails goes by the setting of the computer, and the switch of this page is not one.
 * The logo, which travels beside an email, comes from the page here.
 */
export const asSeen = (html: string, face: Face): string => html
  .replaceAll('(prefers-color-scheme: dark)', face === 'dark' ? 'all' : 'not all')
  .replaceAll(`cid:${EMAIL_LOGO}`, wordmark);

const count = (number: number) => number.toLocaleString(language.code);
const clock = new Intl.DateTimeFormat(language.code, { dateStyle: 'medium', timeStyle: 'medium' });
const time = (when: string) => clock.format(new Date(when));
