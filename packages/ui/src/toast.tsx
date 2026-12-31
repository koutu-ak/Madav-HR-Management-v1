import type { ReactNode } from 'react';
import { IconButton } from './buttons.tsx';
import { Ic, icons } from './icons.tsx';
import './toast.css';

interface ToastProps {
  /** The words of its press to close it. */
  close: string;
  onClose: () => void;
  /** A second line under the first. */
  more?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

/** What floats over the page because something went wrong beside it. It is read aloud at once, and stays until somebody closes it. */
export function Toast({ close, onClose, more, action, children }: ToastProps) {
  return (
    <div className="toast" role="alert">
      <span className="toast-mark"><Ic of={icons.TriangleAlert} /></span>
      <div className="toast-words">
        <p className="toast-line">{children}</p>
        {more && <p className="toast-line">{more}</p>}
        {action}
      </div>
      <IconButton icon={icons.X} label={close} onClick={onClose} />
    </div>
  );
}
