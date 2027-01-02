import type { InputHTMLAttributes, ReactNode } from 'react';
import './fields.css';

/** Several controls beside each other. */
export function Controls({ children }: { children: ReactNode }) {
  return <div className="controls">{children}</div>;
}

/** Controls that are sent together: with their press, or with Enter in one of the fields. */
export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return <form className="controls" noValidate onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>{children}</form>;
}

interface FieldProps {
  /** Its name, which stands over it. */
  label: string;
  value: string;
  onChange: (value: string) => void;
}

type Kind = 'text' | 'search' | 'date' | 'email' | 'code';
// An address and a code are texts to the browser, so that it changes nothing of what was typed or pasted. A phone shows the right keys for each,
// offers the address by itself, and a code that has just come.
const AS: Partial<Record<Kind, InputHTMLAttributes<HTMLInputElement>>> = {
  email: { type: 'text', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false },
  code: { type: 'text', inputMode: 'numeric', autoComplete: 'one-time-code', spellCheck: false },
};

/** A field to type into. `search`: looks for what is typed. `date`: a day, as "2026-12-31", or nothing. `email`: an address. `code`: one that was sent. `text`: a few words, such as a name. `focus`: one types here at once. */
export function Field({ label, kind, value, focus, onChange }: FieldProps & { kind: Kind; focus?: boolean }) {
  return (
    <label className="field">
      {label}
      <input className="field-box" type={kind} autoComplete="off" {...AS[kind]} value={value} autoFocus={focus} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

/** One of a few. `disabled`: it shows what is chosen, and cannot be used now. */
export function Choice({ label, value, onChange, of, disabled }: FieldProps & { of: { value: string; name: string }[]; disabled?: boolean }) {
  return (
    <label className="field">
      {label}
      <select className="field-box" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {of.map((one) => <option key={one.value} value={one.value}>{one.name}</option>)}
      </select>
    </label>
  );
}
