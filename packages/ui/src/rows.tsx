import type { ReactNode } from 'react';
import { Ic, icons } from './icons.tsx';
import './rows.css';

/** One part of a page: its heading, one line under it, and what it holds. */
export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="section-title">{title}</h2>
      {sub && <p className="section-sub">{sub}</p>}
      {children}
    </section>
  );
}

/** A box with one row for each thing. It holds `Item`s. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="rows" role="list">{children}</ul>;
}

/** How a thing is. The words beside the glyph always say it too. */
export type State = 'ok' | 'warn' | 'bad' | 'unknown';
const glyphs = { ok: icons.CircleCheck, warn: icons.TriangleAlert, bad: icons.CircleX, unknown: icons.CircleQuestionMark };

/** A row: a name that names, and a line that reads. `action`: the one thing that can be done with it, at its end. */
export function Item({ state, name, sub, action }: { state?: State; name: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <li className="item">
      {state && <span className={`item-state ${state}`}><Ic of={glyphs[state]} /></span>}
      <div className="item-words">
        <p className="item-name">{name}</p>
        {sub && <p className="item-sub">{sub}</p>}
      </div>
      {action}
    </li>
  );
}
