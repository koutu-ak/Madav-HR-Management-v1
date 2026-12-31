// The three quiet forms every screen has: loading, empty, and something went wrong.
import type { ReactNode } from 'react';
import { Ic, icons } from './icons.tsx';
import './quiet-forms.css';

/** Work in progress: it breathes until it is done. */
function Dot() {
  return <span className="dot" aria-hidden="true" />;
}

export function Loading({ children }: { children: ReactNode }) {
  return <p className="loading"><Dot />{children}</p>;
}

/** The empty card: what is missing here, and one line on why, or what to do. */
export function Empty({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-name">{name}</p>
      <p className="empty-line">{children}</p>
    </div>
  );
}

/** The card that says something went wrong. `trying`: the page tries again by itself. `action`: what a person can do. `more`: a quiet line under it, such as the number of the fault. */
export function WentWrong({ trying, action, more, children }: { trying?: boolean; action?: ReactNode; more?: ReactNode; children: ReactNode }) {
  return (
    <div className="went-wrong">
      {trying ? <Dot /> : <span className="went-wrong-mark"><Ic of={icons.TriangleAlert} /></span>}
      <div className="went-wrong-words">
        <p className="went-wrong-line">{children}</p>
        {more && <p className="went-wrong-more">{more}</p>}
      </div>
      {action}
    </div>
  );
}
