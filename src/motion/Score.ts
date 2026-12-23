// The score: how every element of the page enters, holds and leaves, as a function of where it is on screen.
// One table and one task. Positions are read from layout once (transforms never feed back into them); each value
// then follows its target with a short lag, so the page keeps settling for a moment after the scroll stops.
// At rest an element has no transform at all.

import { motion } from './MotionEngine';
import { layoutBox } from './measure';
import { clamp } from '../lib/rng';

type Kind = 'rise' | 'left' | 'right' | 'tile' | 'draw' | 'grow' | 'words';

/** selector, movement, px of delay between siblings */
const SCORE: readonly [string, Kind, number][] = [
  ['.reg .sx__rule, .cat .sx__rule, .games .sx__rule, .led .sx__rule, .con .sx__rule', 'draw', 0],
  ['.reg .h2, .cat .h2, .games .h2, .led .h2, .con__h', 'words', 26],
  ['.reg .sh > p, .cat .sh > p, .games .sh > p, .con__lead', 'right', 0],
  ['.reg__idx li', 'left', 34],
  ['.paper__text', 'rise', 0],
  ['.paper__fig', 'tile', 0],
  ['.bench__list .row', 'left', 6],
  ['.fold > li', 'left', 0],
  ['.bench__stage', 'tile', 0],
  ['.led__c', 'rise', 38],
  ['.led__base > *', 'rise', 30],
  ['.con__line', 'left', 0],
  ['.con__go', 'grow', 0],
  ['.con__quiet', 'rise', 0],
  ['.fd__top', 'rise', 0],
];

interface Part {
  el: HTMLElement;
  kind: Kind;
  from: number;
  to: number;
  y: number;
  h: number;
  p: number;
  out: number;
  words: HTMLElement[];
  step: number;
  set: boolean;
}

const ease = (t: number) => 1 - (1 - t) ** 3;

function write(a: Part) {
  const e = ease(a.p);
  const u = 1 - e;
  const st = a.el.style;
  const rest = a.p >= 0.999 && a.out <= 0.001;
  if (a.kind === 'words') {
    const n = a.words.length;
    a.words.forEach((w, i) => {
      const t = ease(clamp(a.p * (1 + n * 0.09) - i * 0.09));
      w.style.transform = t >= 0.999 ? '' : `translateY(${((1 - t) * 112).toFixed(2)}%) rotate(${((1 - t) * 7).toFixed(2)}deg)`;
    });
    st.transform = a.out > 0.001 ? `translateX(${(-a.out * 34).toFixed(1)}px)` : '';
    return;
  }
  if (rest) {
    if (a.set) {
      st.transform = st.opacity = st.clipPath = st.transformOrigin = '';
      a.set = false;
    }
    return;
  }
  a.set = true;
  if (a.kind === 'draw') {
    st.transformOrigin = '0 50%';
    st.transform = `scaleX(${e.toFixed(4)})`;
  } else if (a.kind === 'grow') {
    st.clipPath = `inset(0 ${(u * 78).toFixed(2)}% 0 0)`;
  } else if (a.kind === 'tile') {
    st.transformOrigin = a.out > 0 ? '50% 100%' : '50% 0';
    st.transform = `perspective(1400px) translateY(${(u * 130 - a.out * 26).toFixed(1)}px) rotateX(${(u * -16 + a.out * 7).toFixed(2)}deg) scale(${(1 - u * 0.12 - a.out * 0.06).toFixed(4)})`;
  } else {
    const d = u * (a.kind === 'rise' ? 72 : 110) * (a.kind === 'left' ? -1 : 1);
    st.transform = a.kind === 'rise' ? `translateY(${(d - a.out * 24).toFixed(1)}px)` : `translateX(${d.toFixed(1)}px)`;
    st.opacity = clamp(e * 1.35).toFixed(3);
  }
}

/** Starts the score. Returns the stop function, which leaves every element exactly as the stylesheet has it. */
export function playScore(): () => void {
  let parts: Part[] = [];
  const survey = () => {
    const old = new Map(parts.map((a) => [a.el, a]));
    const vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    parts = SCORE.flatMap(([sel, kind, gap]) => {
      let i = 0;
      let parent: Element | null = null;
      return [...document.querySelectorAll<HTMLElement>(sel)].map((el) => {
        i = el.parentElement === parent ? i + 1 : 0;
        parent = el.parentElement;
        const b = layoutBox(el);
        // enters over the lowest fifth of the screen; whatever sits at the foot of the page still finishes
        let from = b.y - vh * 1.03 + i * gap;
        let to = from + vh * (kind === 'tile' ? 0.3 : 0.2);
        // a list is chosen from as a whole: once all of it is on screen, none of its rows is still arriving
        const list = el.closest<HTMLElement>('.bench__list');
        if (list) {
          const box = layoutBox(list);
          to = Math.min(to, box.y + box.h - vh * 0.92);
          from = Math.min(from, to - vh * 0.16);
        }
        if (to > max - 30) {
          to = max - 30;
          from = Math.min(from, to - vh * 0.16);
        }
        const was = old.get(el);
        return { el, kind, from, to, y: b.y, h: b.h, p: was?.p ?? 0, out: was?.out ?? 0, words: [...el.querySelectorAll<HTMLElement>('.w__i')], step: gap, set: was?.set ?? false };
      });
    });
  };
  const aim = (a: Part, s: number) => {
    const p = clamp((s - a.from) / (a.to - a.from));
    // leaving only starts once most of it has gone under the strip
    const out = a.kind === 'tile' || a.kind === 'rise' || a.kind === 'words' ? clamp((s + 56 - (a.y + a.h * 0.42)) / (a.h * 0.7 + 40)) : 0;
    return [p, out] as const;
  };
  survey();
  for (const a of parts) {
    [a.p, a.out] = aim(a, window.scrollY);
    write(a);
  }
  let timer: (() => void) | null = null;
  const later = () => {
    timer?.();
    timer = motion.after(120, survey);
  };
  const ro = new ResizeObserver(later);
  ro.observe(document.body);
  document.fonts?.ready.then(later);
  const off = motion.register(
    (f) => {
      const k = 1 - Math.exp(-f.dt * 11);
      for (const a of parts) {
        const [p, out] = aim(a, f.scrollY);
        if (p === a.p && out === a.out) continue;
        // far off screen there is nobody to ease for
        const near = a.y - f.scrollY < f.vh * 1.5 && a.y + a.h - f.scrollY > -f.vh * 0.5;
        a.p = !near || Math.abs(p - a.p) < 0.002 ? p : a.p + (p - a.p) * k;
        a.out = !near || Math.abs(out - a.out) < 0.002 ? out : a.out + (out - a.out) * k;
        write(a);
      }
    },
    { hz: 120, onScroll: true, label: 'score' },
  );
  return () => {
    off();
    timer?.();
    ro.disconnect();
    for (const a of parts) {
      a.p = 1;
      a.out = 0;
      a.set = true;
      write(a);
    }
  };
}
