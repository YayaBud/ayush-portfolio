import { useLayoutEffect, useState, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

/**
 * Scroll position of an element as an integer 0..steps.
 * 0 while its top is below `from` (fraction of viewport height), `steps` once its top has risen to `to`.
 * Re-renders only when the integer changes, so a long scroll costs `steps` renders, not hundreds.
 * Reduced motion returns `steps` (the finished state) and attaches nothing.
 */
export function useScrollStep<T extends Element>(ref: RefObject<T | null>, steps: number, from = 0.95, to = 0.72): number {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(reduced ? steps : 0);

  useLayoutEffect(() => {
    if (reduced) {
      setStep(steps);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const vh = window.innerHeight;
      const top = el.getBoundingClientRect().top;
      const p = Math.min(1, Math.max(0, (vh * from - top) / (vh * (from - to))));
      setStep(Math.round(p * steps));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, [ref, steps, from, to, reduced]);

  return step;
}
