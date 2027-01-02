import { LOG_ADDRESS, TRIAL_ADDRESS, TRIAL_EMAILS_ADDRESS, wording } from '@madav-hr-management-v1/shared';
import { Button, Empty, FaceSwitch, Frame, Li, List, Page, Toast } from '@madav-hr-management-v1/ui';
import { useEffect, useRef } from 'react';
import { linkTo, useAddress } from './address.ts';
import { Company, companyAt } from './company.tsx';
import { chooseFace, useFace } from './face.ts';
import { showFault, useShownFault } from './faults.ts';
import { Guard } from './guard.tsx';
import { Log } from './log.tsx';
import { NotThere } from './not-there.tsx';
import { beside, placeAt, places, screenAt, WATCH_ADDRESS, type Place } from './places.ts';
import { isTrial, TrialLine, TrialPage, useTrial } from './trial.tsx';
import { TrialEmails } from './trial-emails.tsx';
import { Watch } from './watch.tsx';

/** The whole app: the frame, and in it the screen of the address. */
export function App() {
  const address = useAddress();
  const face = useFace();
  const place = placeAt(address);
  const company = companyAt(address);
  // The real app knows nothing of a trial: its page carries no mark, asks for nothing, and has no such address.
  const trial = useTrial(address);
  const onTrialPage = isTrial() && address === TRIAL_ADDRESS;
  useTab(place ? wording.places[place.id] : onTrialPage ? wording.trial.name : wording.notThere.name, address);
  useFocus(address);
  return (
    <Frame
      words={wording.menu}
      end={<FaceSwitch face={face} words={wording.face} onChange={chooseFace} />}
      note={isTrial() && <TrialLine answer={trial.answer} here={onTrialPage} />}
      menu={(
        <List>
          {places.map((one) => <Li key={one.id} icon={one.icon} on={one === place} {...linkTo(one.path)}>{wording.places[one.id]}</Li>)}
        </List>
      )}
    >
      <Guard key={address} screen={screenAt(address)}>{place ? <Screen place={place} /> : address === WATCH_ADDRESS ? <Watch /> : address === LOG_ADDRESS ? <Log /> : address === TRIAL_EMAILS_ADDRESS ? <TrialEmails /> : company ? <Company id={company} /> : onTrialPage ? <TrialPage {...trial} /> : <NotThere />}</Guard>
      <PageFault />
    </Frame>
  );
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

/** The browser's tab and its history say which page it is. */
function useTab(name: string, address: string): void {
  // A page beside the menu names itself, once it knows that it is there.
  const tab = address === '/' || Object.hasOwn(beside, address) ? wording.appName : wording.tab(name);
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
