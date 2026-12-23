import { layoutDots, MATRIX_ROWS } from '../graphics/dotMatrix';

/** Large dot-matrix numerals. Pure SVG, inherits currentColor, announces the real text to screen readers. */
export function DotNumeral({ text, unit = 6, dim = false }: { text: string; unit?: number; dim?: boolean }) {
  const { dots, cols } = layoutDots(text);
  return (
    <svg
      className="dotnum"
      role="img"
      aria-label={text}
      width={cols * unit}
      height={MATRIX_ROWS * unit}
      viewBox={`0 0 ${cols} ${MATRIX_ROWS}`}
      style={dim ? { opacity: 0.45 } : undefined}
    >
      {dots.map((d) => (
        <circle key={`${d.x}-${d.y}`} cx={d.x + 0.5} cy={d.y + 0.5} r={0.4} fill="currentColor" />
      ))}
    </svg>
  );
}
