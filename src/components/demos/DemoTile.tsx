import type { ReactNode } from 'react';

interface TileProps {
  /** what the picture shows right now, in one sentence */
  label: string;
  /** announce changes of `label` (only after the visitor touched a control) */
  announce: boolean;
  control: ReactNode;
  note: ReactNode;
  children: ReactNode;
}

/** One frame for the three demonstrations: a picture, and under it one control beside one plain line. */
export function DemoTile({ label, announce, control, note, children }: TileProps) {
  return (
    <div className="tile">
      <div className="tile__pic" role="img" aria-label={label}>{children}</div>
      <div className="tile__bar">
        {control}
        <p className="tile__note">{note}</p>
      </div>
      <p className="sr-only" aria-live="polite">{announce ? label : ''}</p>
    </div>
  );
}

/** Two readings of the same thing. The change rolls through one line; the wider reading reserves the width. */
export function Swap({ on, a, b }: { on: boolean; a: ReactNode; b: ReactNode }) {
  return (
    <span className={on ? 'swap is-b' : 'swap'}>
      <span aria-hidden={on}>{a}</span>
      <span aria-hidden={!on}>{b}</span>
    </span>
  );
}

/** Two-state switch: [ first | second ] */
export function Toggle({ label, options, on, onPick }: { label: string; options: readonly [string, string]; on: boolean; onPick: (second: boolean) => void }) {
  return (
    <div className="tog" role="group" aria-label={label}>
      {options.map((o, i) => (
        <button key={o} type="button" className="tog__b label" aria-pressed={on === (i === 1)} onClick={() => onPick(i === 1)}>
          {o}
        </button>
      ))}
    </div>
  );
}
