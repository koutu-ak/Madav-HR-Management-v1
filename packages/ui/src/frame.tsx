import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type MouseEventHandler, type PointerEvent, type ReactNode, type Ref } from 'react';
import wordmark from '../../../design/house-theme/logos/wordmark.png';
import { IconButton } from './buttons.tsx';
import './frame.css';
import { Ic, icons, type Icon } from './icons.tsx';

interface FrameProps {
  words: { menu: string; open: string; close: string; madav: string };
  /** The rows of the menu: `Li` in a `List`. Without them there is no sidebar: nothing can be opened yet. */
  menu?: ReactNode;
  /** What stands at the end of the top bar. */
  end?: ReactNode;
  /** One quiet line over every page, about the app as a whole. */
  note?: ReactNode;
  /** The page. */
  children: ReactNode;
}

/** What stands around every page: the sidebar with the menu, and the top bar. In a narrow window the sidebar opens over the page with a press. */
export function Frame({ words, menu, end, note, children }: FrameProps) {
  const [open, setOpen] = useState(false);
  const wasOpen = useRef(false);
  const sidebar = useRef<HTMLElement>(null);
  const press = useRef<HTMLButtonElement>(null);

  // The focus goes into the menu when it opens, and back to its press when it closes.
  useEffect(() => {
    if (open) (sidebar.current?.querySelector<HTMLElement>('[aria-current]') ?? sidebar.current?.querySelector('a'))?.focus();
    else if (wasOpen.current) press.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // The menu can go while it is open: somebody was signed out.
  useEffect(() => { if (!menu) setOpen(false); }, [menu]);

  // A window made wide again shows the menu beside the page, and has no press for it.
  useEffect(() => {
    if (!open) return;
    const look = () => { if (press.current?.getClientRects().length === 0) setOpen(false); };
    addEventListener('resize', look);
    return () => removeEventListener('resize', look);
  }, [open]);

  const close = () => setOpen(false);
  const closeWhenChosen = (event: MouseEvent) => { if ((event.target as Element).closest('a')) close(); };
  const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
  return (
    <div className={menu ? 'frame' : 'frame alone'} onKeyDown={open ? closeOnEscape : undefined}>
      {open && <div className="scrim when-narrow" onClick={close} />}
      {menu && <Sidebar ref={sidebar} label={words.menu} open={open} onClick={closeWhenChosen} head={(
        <>
          <img className="wordmark" src={wordmark} alt={words.madav} />
          <span className="when-narrow"><IconButton icon={icons.X} label={words.close} onClick={close} /></span>
        </>
      )}>{menu}</Sidebar>}
      <div className="frame-main" inert={open}>
        <TopBar end={end}>
          {menu
            ? <span className="when-narrow"><IconButton ref={press} icon={icons.Menu} label={words.open} expanded={open} onClick={() => setOpen(true)} /></span>
            : <img className="wordmark" src={wordmark} alt={words.madav} />}
        </TopBar>
        {note && <p className="frame-note">{note}</p>}
        {children}
      </div>
    </div>
  );
}

interface SidebarProps {
  label: string;
  open: boolean;
  head: ReactNode;
  onClick: MouseEventHandler;
  ref: Ref<HTMLElement>;
  children: ReactNode;
}

export function Sidebar({ label, open, head, onClick, ref, children }: SidebarProps) {
  return (
    <nav ref={ref} className={open ? 'sidebar open' : 'sidebar'} aria-label={label} onClick={onClick}>
      <div className="sidebar-head">{head}</div>
      {children}
    </nav>
  );
}

export function TopBar({ end, children }: { end?: ReactNode; children?: ReactNode }) {
  return <header className="topbar">{children}<div className="topbar-end">{end}</div></header>;
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list" role="list">{children}</ul>;
}

/** A row of the menu. `on`: the page you are on. */
export function Li({ icon, href, on, onClick, children }: { icon: Icon; href: string; on?: boolean; onClick?: MouseEventHandler<HTMLAnchorElement>; children: string }) {
  // Cut short, the whole name shows under the pointer. One that fits is not said twice.
  const wholeName = (event: PointerEvent<HTMLAnchorElement>) => {
    const name = event.currentTarget.querySelector('.li-name');
    event.currentTarget.title = name && name.scrollWidth > name.clientWidth ? children : '';
  };
  return (
    <li>
      <a className="li" href={href} aria-current={on ? 'page' : undefined} onClick={onClick} onPointerEnter={wholeName}>
        <Ic of={icon} />
        <span className="li-name">{children}</span>
      </a>
    </li>
  );
}
