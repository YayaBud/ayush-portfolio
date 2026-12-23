import { netradReported as R } from '../../data/research';
import { DemoTile, Swap, Toggle } from './DemoTile';
import { useAutoSteps, type TileView } from './useAutoSteps';

const N = R.baselines + 1; // NetrAD + the baselines
const POOLED = R.pooledAurocRank; // reported rank on the pooled score; on every lesion-level score it is first
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
/** ms: until the tile counts as being looked at, then to read the pooled rank */
const DELAYS = [300, 1000] as const;

/**
 * P-02. Fifteen places in a ranking, one of them NetrAD's. Only its reported rank is drawn: the baselines are
 * anonymous, identical plates (no names, scores or order), so nothing about them is invented.
 */
export function BenchmarkStrip({ view }: { view: TileView }) {
  const { step, manual, go } = useAutoSteps(DELAYS, view);
  const on = step === DELAYS.length;
  const rank = on ? 1 : POOLED;
  return (
    <DemoTile
      label={`NetrAD ranks ${ordinal(rank)} of ${N} ${on ? 'when each lesion is scored' : 'on the pooled pixel score'}.`}
      announce={manual}
      control={<Toggle label="Score" options={['Pooled', 'Lesion level']} on={on} onPick={(b) => go(b ? DELAYS.length : 0)} />}
      note={<Swap on={on} a="every pixel counts" b="every lesion counts" />}
    >
      <div className={on ? 'rack is-on' : 'rack'}>
        <p className="rack__rank"><Swap on={on} a={<><b>{ordinal(POOLED)}</b> of {N}</>} b={<><b>{ordinal(1)}</b> of {N}</>} /></p>
        <div className="rack__slots">
          {Array.from({ length: R.baselines }, (_, i) => {
            // the plates ahead of NetrAD on the pooled score step back one place as it passes them
            const ahead = i < POOLED - 1;
            const at = ahead && !on ? i : i + 1;
            return <i key={i} style={{ transform: `translateX(${at * 100}%)`, transitionDelay: ahead ? `${(on ? POOLED - 2 - i : i) * 130}ms` : undefined }} />;
          })}
          <i className="is-net" style={{ transform: `translateX(${(rank - 1) * 100}%)` }}><span>NetrAD</span></i>
        </div>
        <p className="rack__axis label"><span>{ordinal(1)}</span><span>{ordinal(N)}</span></p>
      </div>
    </DemoTile>
  );
}
