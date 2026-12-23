import { useEffect, useState } from 'react';

/** Discrete integer count-up: `ticks` steps over `ms`, settling exactly on `target`. Instant when reduced. */
export function useCountUp(target: number, start: boolean, reduced: boolean, ticks = 14, ms = 900): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!start) return;
    if (reduced) {
      setV(target);
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setV(Math.round((target * i) / ticks));
      if (i >= ticks) window.clearInterval(id);
    }, ms / ticks);
    return () => window.clearInterval(id);
  }, [start, target, reduced, ticks, ms]);
  return reduced ? target : v;
}
