/** The mark: an iris ring around a 3×3 sampling grid, one cell lit. Legible at 20px; mirrors favicon.svg. */
export function Mark({ size = 20 }: { size?: number }) {
  const cells: [number, number, number][] = [
    [9.5, 9.5, 1],
    [14, 9.5, 1],
    [9.5, 14, 0.4],
    [18.5, 14, 0.4],
    [14, 18.5, 1],
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <g fill="currentColor">
        {cells.map(([x, y, o]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" opacity={o} />
        ))}
        <rect x="14" y="14" width="4" height="4" />
      </g>
      <rect x="18.5" y="18.5" width="4" height="4" fill="var(--accent, #416e08)" />
    </svg>
  );
}
