import { useEffect, useState, type RefObject } from 'react';
import { hash2 } from '../lib/rng';
import { motion } from '../motion/MotionEngine';
import { useReducedMotion } from './useReducedMotion';
import { useSeenOnce } from './useViewportActivity';

const RAMP = '.:=#/>*+';

/**
 * A short identifier (a section number) that resolves from density characters into its real value the first
 * time it is seen, left to right, in six 60 ms steps. Once per entry; readable text is never scrambled again.
 */
export function useResolve(text: string, ref: RefObject<Element | null>): string {
  const reduced = useReducedMotion();
  const seen = useSeenOnce(ref, 0.6);
  const [step, setStep] = useState(reduced ? 6 : 0);
  const running = seen && !reduced && step < 6;
  useEffect(() => {
    if (!running) return;
    return motion.register(() => setStep((n) => Math.min(6, n + 1)), { hz: 16, fixed: true, label: 'resolve' });
  }, [running]);
  const done = step >= 6;
  if (done) return text;
  return [...text]
    .map((ch, i) => (i < (step / 6) * text.length ? ch : RAMP[Math.floor(hash2(i, step, 7) * RAMP.length)]))
    .join('');
}
