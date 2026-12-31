import type { ReactNode } from 'react';
import './fields.css';

/** Several controls beside each other. */
export function Controls({ children }: { children: ReactNode }) {
  return <div className="controls">{children}</div>;
}

interface FieldProps {
  /** Its name, which stands over it. */
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** A field to type into. `search`: looks for what is typed. `date`: a day, as "2026-12-31", or nothing. */
export function Field({ label, kind, value, onChange }: FieldProps & { kind: 'search' | 'date' }) {
  return (
    <label className="field">
      {label}
      <input className="field-box" type={kind} value={value} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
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
