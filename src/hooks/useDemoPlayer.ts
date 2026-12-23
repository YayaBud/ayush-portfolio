import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from '../motion/MotionEngine';
import { useReducedMotion } from './useReducedMotion';
import { useSeenOnce } from './useViewportActivity';

export interface PlayerView {
  phase: number;
  /** progress through the current phase, quantised to 1/16 so a render happens only when it visibly changes */
  k: number;
  playing: boolean;
  /** the automatic demonstration is still in charge (no deliberate input yet) */
  auto: boolean;
  done: boolean;
}

interface Opts {
  /** seconds per phase; the last phase is held */
  durations: readonly number[];
  /** fraction of the element that must be visible before the demonstration begins */
  threshold?: number;
  hz?: number;
}

/**
 * Autoplay for a staged demonstration. The clock is the shared scheduler (visibility-gated), the state
 * lives in a ref, and React hears about it at `hz` only when something visibly changed.
 * Deliberate input (goto, reset, step) clears `auto` and the player never overrides the visitor afterwards.
 * It plays through once and holds the final phase: it does not loop under a reader.
 */
export function useDemoPlayer({ durations, threshold = 0.4, hz = 15 }: Opts) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const seen = useSeenOnce(ref, threshold);
  const last = durations.length - 1;
  const st = useRef({ phase: 0, t: 0, playing: false, auto: true, done: false });
  const [view, setView] = useState<PlayerView>({ phase: 0, k: 0, playing: false, auto: true, done: false });

  const publish = useCallback(() => {
    const s = st.current;
    const k = s.phase >= last ? 1 : Math.round(Math.min(1, s.t / durations[s.phase]) * 16) / 16;
    setView((v) => (v.phase === s.phase && v.k === k && v.playing === s.playing && v.auto === s.auto && v.done === s.done ? v : { phase: s.phase, k, playing: s.playing, auto: s.auto, done: s.done }));
  }, [durations, last]);

  // begin when the element is properly on screen. Reduced motion: show the finished state, still controllable.
  useEffect(() => {
    if (!seen) return;
    const s = st.current;
    if (!s.auto) return;
    if (reduced) {
      s.phase = last;
      s.done = true;
      s.playing = false;
    } else s.playing = true;
    publish();
  }, [seen, reduced, last, publish]);

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    return motion.register(
      (f, dt) => {
        const s = st.current;
        if (!s.playing || (f.paused && s.auto)) return;
        s.t += dt;
        while (s.phase < last && s.t >= durations[s.phase]) {
          s.t -= durations[s.phase];
          s.phase++;
        }
        if (s.phase >= last) {
          s.phase = last;
          s.t = 0;
          s.playing = false;
          s.done = true;
        }
        publish();
      },
      { hz, el, margin: 40, label: 'demo-player' },
    );
  }, [durations, hz, last, reduced, publish]);

  const api = {
    /** the live clock, for canvases that draw faster than React is told */
    peek: () => st.current,
    play() {
      const s = st.current;
      if (s.done) {
        s.phase = 0;
        s.t = 0;
        s.done = false;
      }
      s.playing = !reduced;
      if (reduced) {
        s.phase = last;
        s.done = true;
      }
      publish();
    },
    pause() {
      st.current.playing = false;
      publish();
    },
    reset() {
      const s = st.current;
      s.phase = 0;
      s.t = 0;
      s.playing = false;
      s.done = false;
      s.auto = false;
      publish();
    },
    goto(i: number) {
      const s = st.current;
      s.phase = Math.max(0, Math.min(last, i));
      s.t = 0;
      s.playing = false;
      s.auto = false;
      s.done = s.phase === last;
      publish();
    },
    step(d: number) {
      api.goto(st.current.phase + d);
    },
    /** replay the whole demonstration automatically */
    replay() {
      const s = st.current;
      s.phase = 0;
      s.t = 0;
      s.done = false;
      s.auto = true;
      s.playing = !reduced;
      if (reduced) {
        s.phase = last;
        s.done = true;
      }
      publish();
    },
  };
  return { ref, view, api };
}
