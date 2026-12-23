import { hash2, valueNoise } from '../../lib/rng';
import { DemoTile } from './DemoTile';
import { useAutoSteps, type TileView } from './useAutoSteps';

/** ms spent in: 0 healthy · 1 lesions painted · 2 the mask is known · (3 the result, held) */
const DELAYS = [600, 1000, 900] as const;
const SAYS = [
  'a patch of healthy retina',
  'lesions are painted onto it',
  'the mask is known, because the lesions were painted',
  'trained on painted lesions, the network reaches 4 times the average precision of one trained on 81 expert-labelled images',
];

const COLS = 40;
const ROWS = 15;
const P = 10;
/** where lesions are painted: middle and radius, in cells */
const SPOTS = [[7, 4, 1.7], [17, 10, 2.3], [26, 4, 1.3], [33, 9, 2]] as const;
const square = (x: number, y: number, z: number) => `M${x - z / 2} ${y - z / 2}h${z}v${z}h${-z}z`;

let healthy = '';
const painted = SPOTS.map(() => '');
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++) {
    const px = (x + 0.5) * P;
    const py = (y + 0.5) * P;
    healthy += square(px, py, Math.round(2 + 3 * valueNoise(x * 0.22, y * 0.3, 9)));
    SPOTS.forEach(([sx, sy, r], i) => {
      // a disc with a noisy edge: what the paper calls procedural noise
      if (Math.hypot(x - sx, y - sy) < r + (hash2(x, y, 7) - 0.5) * 0.9) painted[i] += square(px, py, 9);
    });
  }
const brackets = SPOTS.map(([sx, sy, r]) => {
  const [x, y, m, l] = [(sx + 0.5) * P, (sy + 0.5) * P, (r + 1.3) * P, 7];
  return `M${x - m} ${y - m + l}v${-l}h${l}M${x + m - l} ${y - m}h${l}v${l}M${x + m} ${y + m - l}v${l}h${-l}M${x - m + l} ${y + m}h${-l}v${-l}`;
}).join('');

/** P-01. A healthy patch gets lesions, the labels come free, and the bars are the paper's own ratio. */
export function PaintDemo({ view }: { view: TileView }) {
  const { step, manual, replay } = useAutoSteps(DELAYS, view);
  return (
    <DemoTile
      label={`Schematic patch, reported result: ${SAYS[step]}.`}
      announce={manual && step === DELAYS.length}
      control={<button type="button" className="tog__b tog__b--solo label" onClick={replay}>Replay</button>}
      note="precision on microaneurysms"
    >
      <div className={'paint' + [1, 2, 3].map((s) => (step >= s ? ` s${s}` : '')).join('')}>
        <svg viewBox={`0 0 ${COLS * P} ${ROWS * P}`} aria-hidden="true">
          <path className="paint__h" d={healthy} />
          {painted.map((d, i) => <path key={i} className="paint__l" d={d} style={{ transitionDelay: `${i * 140}ms` }} />)}
          <path className="paint__m" d={brackets} />
        </svg>
        <dl className="paint__bars">
          <div><dt>81 images labelled by experts</dt><dd><i /><b>1×</b></dd></div>
          <div className="is-ours"><dt>Painted lesions, no labels</dt><dd><i /><b>4×</b></dd></div>
        </dl>
      </div>
    </DemoTile>
  );
}
