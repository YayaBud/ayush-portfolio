import { DemoTile } from './DemoTile';
import { useAutoSteps, type TileView } from './useAutoSteps';

/** ms spent in: 0 the frame · 1 a rough first mask · 2 the crop is enlarged · 3 the second mask · (4 six hospitals, held) */
const DELAYS = [500, 900, 900, 900] as const;
const SAYS = [
  'one frame with a small polyp in it',
  'the first look gives a rough mask',
  'the area around that mask is enlarged',
  'the same network looks again and draws a tighter mask',
  'ranked first at each of six unseen hospitals',
];
const HOSPITALS = 6;
/** the polyp, as seen in the enlarged crop; the frame shows the same shape at a quarter of the size */
const POLYP = 'M58 88C52 66 66 46 90 44c26-2 44 12 44 36 0 26-18 40-42 40-20 0-30-12-34-32z';
const ROUGH = 'M44 92L46 58L72 34H112L144 52L148 96L122 130H78Z';

/** P-03. Look, zoom in on the answer, look again. The picture is a schematic; the six places are the paper's result. */
export function LookTwiceDemo({ view }: { view: TileView }) {
  const { step, manual, replay } = useAutoSteps(DELAYS, view);
  return (
    <DemoTile
      label={`Schematic, look twice: ${SAYS[step]}.`}
      announce={manual && step === DELAYS.length}
      control={<button type="button" className="tog__b tog__b--solo label" onClick={replay}>Replay</button>}
      note="same network, both times"
    >
      <div className={'look' + [1, 2, 3, 4].map((s) => (step >= s ? ` s${s}` : '')).join('')}>
        <svg viewBox="0 0 400 176" aria-hidden="true">
          <g className="look__frame">
            <rect x="0.5" y="0.5" width="183" height="175" />
            {/* folds of the bowel, running away from the camera */}
            {[84, 66, 49, 33, 19].map((r, i) => <ellipse key={r} cx={92 - i * 5} cy={88 + i * 4} rx={r} ry={r * 0.9} />)}
            <ellipse className="look__deep" cx="66" cy="108" rx="9" ry="8" />
          </g>
          <g transform="translate(112 22) scale(0.25)">
            <path className="look__p" d={POLYP} />
            <path className="look__r" d={ROUGH} />
            <path className="look__t" d={POLYP} />
          </g>
          <path className="look__box" d="M112 22h48v43h-48z" />
          <path className="look__ray" pathLength="1" d="M160 22L216.5 0.5M160 65L216.5 175.5" />
          <g className="look__crop">
            <rect x="216.5" y="0.5" width="183" height="175" />
            <g transform="translate(212 4)">
              <path className="look__p" d={POLYP} />
              <path className="look__r" d={ROUGH} />
              <path className="look__t" pathLength="1" d={POLYP} />
            </g>
          </g>
        </svg>
        <ol className="look__six">
          {Array.from({ length: HOSPITALS }, (_, i) => <li key={i} style={{ transitionDelay: `${i * 90}ms` }}>1st</li>)}
        </ol>
        <p className="look__cap label"><span>Hospital 1</span><span>Hospital {HOSPITALS}</span></p>
      </div>
    </DemoTile>
  );
}
