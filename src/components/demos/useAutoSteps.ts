import { useEffect, useState } from 'react';
import { motion } from '../../motion/MotionEngine';
import { useMotionPaused } from '../../hooks/useMotionPaused';
import { useReducedMotion } from '../../hooks/useReducedMotion';

/** ahead: not reached yet · live: in full on screen, in the row being read · past: its top has left the screen */
export type TileView = 'ahead' | 'live' | 'past';

/**
 * The clock of a research tile: a few discrete states, played once and held. CSS transitions draw what
 * happens between two states. It runs only while the tile is `live`. A run that has begun and is scrolled
 * away goes straight to its last state, and a tile already scrolled past shows it, so none is ever left
 * resting on its first half. A deliberate choice (go) ends the automatic run.
 * Reduced motion and the global pause show the final state; Replay still works there, as discrete steps.
 */
export function useAutoSteps(delays: readonly number[], view: TileView) {
  const last = delays.length;
  const reduced = useReducedMotion();
  const paused = useMotionPaused();
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'auto' | 'replay' | 'manual'>('auto');
  const auto = mode === 'auto';
  const live = view === 'live';
  const held = auto && (reduced || paused || view === 'past');
  const running = step < last && (mode === 'replay' || (auto && live && !held));

  useEffect(() => {
    if (auto && !live) setStep((s) => (s > 0 ? last : s));
  }, [auto, live, last]);

  useEffect(() => {
    if (!running) return;
    return motion.after(delays[step], () => setStep(step + 1));
  }, [running, step, delays]);

  return {
    step: held ? last : step,
    /** the visitor has taken over, so state changes may be announced */
    manual: !auto,
    go(i: number) {
      setMode('manual');
      setStep(i);
    },
    replay() {
      setMode('replay');
      setStep(0);
    },
  };
}
