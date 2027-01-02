import { ACCOUNT_ADDRESS, LOG_ADDRESS, SET_UP_ADDRESS, SETTINGS_ADDRESS, TRIAL_ADDRESS, TRIAL_EMAILS_ADDRESS, wording } from '@madav-hr-management-v1/shared';
import { Button, Empty, FaceSwitch, Frame, Li, List, Loading, Page, Toast } from '@madav-hr-management-v1/ui';
import { useEffect, useRef, useState } from 'react';
import { linkTo, open, useAddress } from './address.ts';
import { Company, companyAt } from './company.tsx';
import { chooseFace, useFace } from './face.ts';
import { showFault, useShownFault } from './faults.ts';
import { Guard } from './guard.tsx';
import { Log } from './log.tsx';
import { NotThere } from './not-there.tsx';
import { WhoIsWhere, PartsScreen } from './parts.tsx';
import { beside, partAt, placeAt, places, screenAt, WATCH_ADDRESS, type Place } from './places.ts';
import { Questions, SetUpPage } from './set-up.tsx';
import { Settings } from './settings.tsx';
import { Account, ChooseCompany, SignIn } from './sign-in.tsx';
import { isTrial, TrialLine, TrialPage, useTrial } from './trial.tsx';
import { TrialEmails } from './trial-emails.tsx';
import { Watch } from './watch.tsx';
import { readMoved, signOut, useLooking, useMoved, useWho } from './who.ts';

/** The whole app: the frame, and in it the screen of the address. Whoever is not signed in gets the sign-in in the place of every screen, and then the one they wanted. */
export function App() {
  const address = useAddress();
  const face = useFace();
  useLooking();
  const who = useWho();
  const place = placeAt(address);
  const company = companyAt(address);
  const part = partAt(address);
  // The real app knows nothing of a trial: its page carries no mark, asks for nothing, and has no such address.
  const trial = useTrial(address);
  const onTrialPage = isTrial() && address === TRIAL_ADDRESS;
  const has = place !== undefined || company !== undefined || part !== undefined || onTrialPage || address === ACCOUNT_ADDRESS || address === SET_UP_ADDRESS || Object.hasOwn(beside, address);
  // These are for everybody: one of them shows the code, and where nothing is, nothing has to be kept from anybody.
  const isOpen = onTrialPage || address === TRIAL_EMAILS_ADDRESS || address === SET_UP_ADDRESS || !has;
  const signedIn = who?.state === 'signed-in' ? who : undefined;
  const inside = signedIn?.company !== undefined || who?.state === 'away';
  const onAccount = address === ACCOUNT_ADDRESS && signedIn !== undefined;
  const own = place ? wording.places[place.id] : onTrialPage ? wording.trial.name : onAccount ? wording.account.name : address === SET_UP_ADDRESS ? wording.setUp.name : part ? undefined : wording.notThere.name;
  useTab(inside || isOpen ? own : signedIn && !signedIn.companies.length ? wording.setUp.name : who && wording.signIn.name, address, !inside && !isOpen);
  useFocus(address);
  const screen = () => {
    if (!who && !isOpen) return <Page><Loading>{wording.loading}</Loading></Page>;
    if (!isOpen && who?.state === 'nobody') return <SignIn {...who} />;
    if (address === SET_UP_ADDRESS) return who ? <SetUpPage who={who} /> : <Page><Loading>{wording.loading}</Loading></Page>;
    // Invited, and not done yet: the questions stand in the place of every screen, on every device.
    if (!isOpen && signedIn && !signedIn.companies.length) return <Questions />;
    if (!isOpen && signedIn && !signedIn.company) return <ChooseCompany companies={signedIn.companies} />;
    if (place) return <Screen place={place} />;
    if (address === SETTINGS_ADDRESS) return <Settings />;
    if (address === WATCH_ADDRESS) return <Watch />;
    if (address === LOG_ADDRESS) return <Log />;
    if (address === TRIAL_EMAILS_ADDRESS) return <TrialEmails />;
    if (part) return part.which === 'who' ? <WhoIsWhere id={part.id} /> : <PartsScreen part={part.which} id={part.id} />;
    if (company) return <Company id={company} />;
    if (onTrialPage) return <TrialPage {...trial} />;
    return onAccount ? <Account {...signedIn} /> : <NotThere />;
  };
  return (
    <Frame
      words={wording.menu}
      end={(
        <>
          {signedIn && <WhoIsIn name={signedIn.name} />}
          {who?.state === 'nobody' && isOpen && <Button {...linkTo('/')}>{wording.signIn.name}</Button>}
          <FaceSwitch face={face} words={wording.face} onChange={chooseFace} />
        </>
      )}
      note={isTrial() && <TrialLine answer={trial.answer} here={onTrialPage} />}
      menu={inside && (
        <List>
          {places.map((one) => <Li key={one.id} icon={one.icon} on={one === place} {...linkTo(one.path)}>{wording.places[one.id]}</Li>)}
        </List>
      )}
    >
      {/* Whoever goes over to another company, or is somebody else now, begins anew: nothing of before stays on the screen. */}
      <Guard key={`${address} ${who?.state} ${signedIn?.company?.id} ${signedIn?.who}`} screen={screenAt(address)}>{screen()}</Guard>
      <PageFault />
      <WentOver />
    </Frame>
  );
}

/** At the top of every page: who is signed in, and the way out. Whoever has not chosen a company yet has no name there. */
function WhoIsIn({ name }: { name?: string }) {
  const [failed, setFailed] = useState<string>();
  const { out, open: whole } = wording.account;
  const go = async () => {
    setFailed(undefined);
    const { number } = await signOut(false);
    setFailed(number);
    if (number === undefined) open('/');
  };
  return (
    <>
      {name !== undefined && <Button label={whole(name)} {...linkTo(ACCOUNT_ADDRESS)}>{name}</Button>}
      <Button onClick={() => { void go(); }}>{out}</Button>
      {failed !== undefined && <Toast close={wording.fault.close} onClose={() => setFailed(undefined)} more={failed && wording.fault.number(failed)}>{wording.signIn.notDone}</Toast>}
    </>
  );
}

/** In another window somebody went over to another company, or somebody else signed in. This page shows that now, and says so. */
function WentOver() {
  const moved = useMoved();
  if (!moved) return null;
  const { movedTo, movedOut, somebodyElse, somebodyNew, undone, undoneHere } = wording.account;
  const { company, name, another } = moved;
  const says = another ? (name !== undefined && company !== undefined ? somebodyElse(name, company) : somebodyNew) : company !== undefined ? movedTo(company) : movedOut;
  return <Toast close={wording.fault.close} onClose={readMoved} more={moved.undone && (another ? undoneHere : undone)}>{says}</Toast>;
}

function Screen({ place }: { place: Place }) {
  if (place.screen) return <place.screen />;
  const { title, name, line } = wording.builtLater;
  return <Page title={title(wording.places[place.id])}><Empty name={name}>{line}</Empty></Page>;
}

/** Something broke beside the drawing of a screen, such as a press. The screen still stands, so it is told over it. */
function PageFault() {
  const number = useShownFault();
  if (!number) return null;
  const { page, again, close } = wording.fault;
  return (
    <Toast close={close} onClose={() => showFault(undefined)} more={wording.fault.number(number)} action={<Button onClick={() => location.reload()}>{again}</Button>}>{page}</Toast>
  );
}

/** The browser's tab and its history say which page it is. Without a name it is not known yet. `sure`: whatever stands at this address, it is the sign-in that is shown. */
function useTab(name: string | undefined, address: string, sure: boolean): void {
  // A page beside the menu names itself, once it knows that it is there.
  const tab = name === undefined || (!sure && (address === '/' || Object.hasOwn(beside, address))) ? wording.appName : wording.tab(name);
  useEffect(() => { document.title = tab; }, [tab, address]);
}

/** When another page opens, the focus begins on it, as after loading one. Then it is read aloud, and the Tab key goes on from there. */
function useFocus(address: string): void {
  const before = useRef(address);
  useEffect(() => {
    if (before.current !== address) document.querySelector('main')?.focus({ preventScroll: true });
    before.current = address;
  }, [address]);
}
