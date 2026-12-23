import { MODELS, attribution } from '../../simulations/rankingEvaluation';
import { DemoTile, Swap, Toggle } from './DemoTile';
import { useAutoSteps, type TileView } from './useAutoSteps';

/** the bars' axis, printed under them */
const LO = 55;
const HI = 70;
const frac = (score: number) => (score - LO) / (HI - LO);

// computed from the illustrative per-type table; no rank is written down anywhere
const ROWS = MODELS.map((m) => {
  const { raw, normOnly } = attribution(m);
  return { name: m.name, raw, norm: normOnly };
});
const rank = (key: 'raw' | 'norm') => {
  const order = [...ROWS].sort((a, b) => b[key] - a[key]).map((r) => r.name);
  return ROWS.map((r) => order.indexOf(r.name));
};
const RANK = { raw: rank('raw'), norm: rank('norm') };
/** ms: until the tile counts as being looked at, then to read the first ranking */
const DELAYS = [300, 1000] as const;

/** P-04. The scoring rule changes, the points it had thrown away come back (green), and the rows trade places. */
export function GqaLeaderboard({ view }: { view: TileView }) {
  const { step, manual, go } = useAutoSteps(DELAYS, view);
  const on = step === DELAYS.length;
  const key = on ? 'norm' : 'raw';
  const said = [...ROWS].sort((a, b) => b[key] - a[key]).map((r, i) => `${i + 1}, ${r.name}, ${r[key].toFixed(1)}`).join('; ');

  return (
    <DemoTile
      label={`Illustrative ranking of three models under ${on ? 'normalised matching' : 'raw string matching'}: ${said}.`}
      announce={manual}
      control={<Toggle label="Scoring rule" options={['Raw match', 'Normalised']} on={on} onPick={(b) => go(b ? DELAYS.length : 0)} />}
      note={<>“the dog” <b className={on ? 'is-eq' : 'is-ne'}><Swap on={on} a="≠" b="=" /></b> “dog”</>}
    >
      <div className={on ? 'gqa is-on' : 'gqa'}>
        <div className="gqa__rows">
          <ol className="gqa__ranks">
            <li>1</li>
            <li>2</li>
            <li>3</li>
          </ol>
          {ROWS.map((r, i) => {
            const up = RANK.norm[i] < RANK.raw[i];
            return (
              <div key={r.name} className={up ? 'gqa__row is-up' : 'gqa__row'} style={{ transform: `translateY(${RANK[key][i] * 100}%)` }}>
                <span className="gqa__name">{r.name}</span>
                <span className="gqa__bar">
                  <i className="gqa__gain" style={{ transform: `scaleX(${frac(r[key])})` }} />
                  <i style={{ transform: `scaleX(${frac(r.raw)})` }} />
                </span>
                <span className="gqa__val tnum"><Swap on={on} a={r.raw.toFixed(1)} b={r.norm.toFixed(1)} /></span>
              </div>
            );
          })}
        </div>
        <p className="gqa__axis label"><span>{LO}%</span><span>{HI}%</span></p>
      </div>
    </DemoTile>
  );
}
