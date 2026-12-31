import { wording } from '@madav-hr-management-v1/shared';
import { Button, Empty, FaceSwitch, Frame, Li, List, Page } from '@madav-hr-management-v1/ui';
import { useEffect, useRef } from 'react';
import { linkTo, useAddress } from './address.ts';
import { chooseFace, useFace } from './face.ts';
import { Guard } from './guard.tsx';
import { places, type Place } from './places.ts';

/** The whole app: the frame, and in it the screen of the address. */
export function App() {
  const address = useAddress();
  const face = useFace();
  const place = places.find((one) => one.path === address);
  useTab(place);
  useFocus(address);
  return (
    <Frame
      words={wording.menu}
      end={<FaceSwitch face={face} words={wording.face} onChange={chooseFace} />}
      menu={(
        <List>
          {places.map((one) => <Li key={one.id} icon={one.icon} on={one === place} {...linkTo(one.path)}>{wording.places[one.id]}</Li>)}
        </List>
      )}
    >
      <Guard key={address}>{place ? <Screen place={place} /> : <NotThere />}</Guard>
    </Frame>
  );
}

function Screen({ place }: { place: Place }) {
  if (place.screen) return <place.screen />;
  const { title, name, line } = wording.builtLater;
  return <Page title={title(wording.places[place.id])}><Empty name={name}>{line}</Empty></Page>;
}

/** An address that does not exist: a friendly page with the way back. */
function NotThere() {
  const { title, line, back } = wording.notThere;
  return <Page title={title} sub={line}><Button {...linkTo('/')}>{back}</Button></Page>;
}

/** The browser's tab and its history say which page it is. */
function useTab(place: Place | undefined): void {
  const name = place ? wording.places[place.id] : wording.notThere.name;
  const tab = place?.path === '/' ? wording.appName : wording.tab(name);
  useEffect(() => { document.title = tab; }, [tab]);
}

/** When another page opens, the focus begins on it, as after loading one. Then it is read aloud, and the Tab key goes on from there. */
function useFocus(address: string): void {
  const before = useRef(address);
  useEffect(() => {
    if (before.current !== address) document.querySelector('main')?.focus({ preventScroll: true });
    before.current = address;
  }, [address]);
}
