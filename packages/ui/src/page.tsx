import type { ReactNode } from 'react';
import './page.css';

interface PageProps {
  /** A short phrase that ends in a full stop. Left out only while it is not known yet. */
  title?: string;
  /** One line under the title. */
  sub?: string;
  /** What changes on this page by itself is read aloud. */
  live?: boolean;
  children?: ReactNode;
}

/** One page: its title, one line under it, and what it holds. The frame moves the focus here when a place is opened. */
export function Page({ title, sub, live, children }: PageProps) {
  return (
    <main className="page" tabIndex={-1} aria-live={live ? 'polite' : undefined}>
      {title && <Title words={title} />}
      {sub && <p className="page-sub">{sub}</p>}
      {children}
    </main>
  );
}

/** A title of the House theme: its last word stands in the accent. */
function Title({ words }: { words: string }) {
  const [, first = '', last = ''] = /^(.*?)(\S*)$/s.exec(words.trim()) ?? [];
  return <h1 className="title">{first}<em>{last}</em></h1>;
}
