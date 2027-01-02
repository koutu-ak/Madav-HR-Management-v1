import type { MouseEventHandler, ReactNode, Ref } from 'react';
import './buttons.css';
import { Ic, icons, type Icon } from './icons.tsx';

/** A button that says what happens. With `href` it leads to an address, and is a link. `label` says more, for whoever does not see what it stands beside. `submit`: it sends the `Form` it stands in. `kind: 'primary'`: the main button, one on a screen at most. */
export function Button({ kind, href, label, submit, onClick, children }: { kind?: 'primary'; href?: string; label?: string; submit?: boolean; onClick?: MouseEventHandler<HTMLElement>; children: ReactNode }) {
  const className = kind ? `button ${kind}` : 'button';
  return href === undefined
    ? <button type={submit ? 'submit' : 'button'} className={className} aria-label={label} onClick={onClick}>{children}</button>
    : <a className={className} aria-label={label} href={href} onClick={onClick}>{children}</a>;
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
