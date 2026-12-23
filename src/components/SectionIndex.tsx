import { useRef } from 'react';
import { useResolve } from '../hooks/useResolve';

interface Props {
  n: string;
  name: string;
  meta?: string;
}

/** // 02  RESEARCH ─────────────── [ 3 PAPERS · FIRST AUTHOR ON EACH ]  (the number resolves once, on entry) */
export function SectionIndex({ n, name, meta }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useResolve(n, ref);
  return (
    <div className="sx label" ref={ref}>
      <span className="sx__slash" aria-hidden="true">//</span>
      <span className="sx__n" aria-label={n}>
        <span aria-hidden="true">{shown}</span>
      </span>
      <span className="sx__name">{name}</span>
      <span className="sx__rule" aria-hidden="true" />
      {meta && <span className="sx__meta">{meta}</span>}
    </div>
  );
}
