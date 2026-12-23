import { useEffect, useMemo, useRef } from 'react';
import { glyphRows, MATRIX_ROWS } from '../graphics/dotMatrix';
import { motion } from '../motion/MotionEngine';

/**
 * A dot-matrix display. Every character is a fixed 5×7 panel of dots that stays in place; changing the
 * value switches only the dots that differ: the old ones go off together, the new ones come on in three
 * column groups over ~170 ms. Unchanged digits do not move. Off dots stay as a faint ghost grid, like a
 * real panel. Updates are imperative (attributes on existing circles), so a change costs no React render.
 */
const bits = (ch: string) => glyphRows(ch).map((r) => [...r].map((c) => c === '1'));
const GROUPS = [[0, 1], [2, 3], [4]];

export function DotCounter({ text, unit = 6, dim = false, instant = false }: { text: string; unit?: number; dim?: boolean; instant?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  /** per digit: the character it is showing or already switching to, and its pending switches */
  const shown = useRef<(string | undefined)[]>([]);
  const pending = useRef<(() => void)[][]>([]);
  const n = text.length;
  const cols = n * 6 - 1;

  const circles = useMemo(() => {
    const out: { s: number; x: number; y: number }[] = [];
    for (let s = 0; s < n; s++) for (let y = 0; y < MATRIX_ROWS; y++) for (let x = 0; x < 5; x++) out.push({ s, x, y });
    return out;
  }, [n]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const nodes = el.querySelectorAll<SVGCircleElement>('circle');
    const set = (s: number, x: number, y: number, on: boolean) => {
      const c = nodes[(s * MATRIX_ROWS + y) * 5 + x];
      if (!c) return;
      c.setAttribute('r', on ? '0.42' : '0.2');
      c.setAttribute('opacity', on ? '1' : '0.16');
    };
    for (let s = 0; s < n; s++) {
      // a digit that is not changing keeps its own pending switches: cancelling them would leave it half lit
      if (shown.current[s] === text[s]) continue;
      const first = shown.current[s] === undefined;
      pending.current[s]?.forEach((off) => off());
      pending.current[s] = [];
      shown.current[s] = text[s];
      const b = bits(text[s] ?? ' ');
      if (first || instant || motion.frame.reduced) {
        for (let y = 0; y < MATRIX_ROWS; y++) for (let x = 0; x < 5; x++) set(s, x, y, b[y][x]);
        continue;
      }
      // off first, together
      for (let y = 0; y < MATRIX_ROWS; y++) for (let x = 0; x < 5; x++) if (!b[y][x]) set(s, x, y, false);
      // then the new dots, in column groups
      GROUPS.forEach((g, gi) => {
        pending.current[s].push(
          motion.after(50 + gi * 55, () => {
            for (const x of g) for (let y = 0; y < MATRIX_ROWS; y++) if (b[y][x]) set(s, x, y, true);
          }),
        );
      });
    }
  }, [text, n, instant]);

  // unmount (and StrictMode's remount) forgets everything, so the next effect lights the full value at once
  useEffect(
    () => () => {
      pending.current.flat().forEach((off) => off());
      pending.current = [];
      shown.current = [];
    },
    [],
  );

  return (
    <svg
      ref={svg}
      className="dotnum"
      role="img"
      aria-label={text}
      width={cols * unit}
      height={MATRIX_ROWS * unit}
      viewBox={`0 0 ${cols} ${MATRIX_ROWS}`}
      style={dim ? { opacity: 0.5 } : undefined}
    >
      {circles.map((c) => (
        <circle key={`${c.s}-${c.x}-${c.y}`} cx={c.s * 6 + c.x + 0.5} cy={c.y + 0.5} r={0.2} fill="currentColor" opacity={0.16} />
      ))}
    </svg>
  );
}
