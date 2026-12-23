import { useEffect, useRef } from 'react';
import { motion } from '../motion/MotionEngine';

/**
 * Fixed-rate simulation clock on the shared scheduler (no private requestAnimationFrame loop).
 * Visual updates stay on the frame; the model advances in discrete ticks at `hz`, catching up after a
 * slow frame (at most four ticks) and never after the tab was hidden. Nothing is left behind: the task is
 * unregistered when `running` flips or the component unmounts.
 */
export function useSimulationClock(onTick: (dtMs: number, tick: number) => void, hz: number, running: boolean) {
  const cb = useRef(onTick);
  useEffect(() => {
    cb.current = onTick;
  });
  useEffect(() => {
    if (!running) return;
    let n = 0;
    return motion.register((_f, dt) => cb.current(dt * 1000, n++), { hz, fixed: true, label: 'sim-clock' });
  }, [hz, running]);
}
