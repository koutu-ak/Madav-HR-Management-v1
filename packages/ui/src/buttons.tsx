import type { MouseEventHandler, ReactNode, Ref } from 'react';
import './buttons.css';
import { Ic, icons, type Icon } from './icons.tsx';

/** A button that says what happens. With `href` it leads to an address, and is a link. */
export function Button({ href, onClick, children }: { href?: string; onClick?: MouseEventHandler<HTMLElement>; children: ReactNode }) {
  return href === undefined
    ? <button type="button" className="button" onClick={onClick}>{children}</button>
    : <a className="button" href={href} onClick={onClick}>{children}</a>;
}

interface IconButtonProps {
  icon: Icon;
  /** What happens, in words: read aloud, and shown under the pointer. */
  label: string;
  boxed?: boolean;
  onClick: () => void;
  expanded?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** A press with a glyph alone. */
export function IconButton({ icon, label, boxed, onClick, expanded, ref }: IconButtonProps) {
  return (
    <button ref={ref} type="button" className={boxed ? 'icon-button boxed' : 'icon-button'} aria-label={label} title={label} aria-expanded={expanded} onClick={onClick}>
      <Ic of={icon} />
    </button>
  );
}

export type Face = 'dark' | 'light';

/** The switch of the face. It shows the one it changes to: a sun in the dark face, a moon in the light. */
export function FaceSwitch({ face, words, onChange }: { face: Face; words: { toLight: string; toDark: string }; onChange: (face: Face) => void }) {
  return face === 'dark'
    ? <IconButton boxed icon={icons.Sun} label={words.toLight} onClick={() => onChange('light')} />
    : <IconButton boxed icon={icons.Moon} label={words.toDark} onClick={() => onChange('dark')} />;
}
