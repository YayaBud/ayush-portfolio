import { CANDIDATES, QUESTION } from '../../simulations/inferenceTrace';
import { DemoTile, Swap } from './DemoTile';
import { useAutoSteps, type TileView } from './useAutoSteps';

/** ms spent in: 0 question · 1 two readings · 2 both reach selection · 3 one is chosen · (4 answer, held) */
const DELAYS = [400, 950, 850, 700] as const;
const SAYS = [
  'one question',
  'the question produces two candidate readings of the image',
  'both readings reach selection',
  'selection keeps reading A and drops B',
  'generation writes the answer from reading A',
];

/** two cups and a jar on a shelf; what a reading counted is filled in */
function Shelf({ jar }: { jar: boolean }) {
  const cup = (x: number) => (
    <g key={x}>
      <path className="is-hit" d={`M${x} 17h19v12a7 7 0 0 1-7 7h-5a7 7 0 0 1-7-7z`} />
      <path d={`M${x + 19} 20h2a4 4 0 0 1 0 9h-2`} />
    </g>
  );
  return (
    <svg className="flow__shelf" viewBox="0 0 120 42" aria-hidden="true">
      {cup(11)}
      {cup(47)}
      <path className={jar ? 'is-hit' : ''} d="M86 14a5 5 0 0 1 4-5h13a5 5 0 0 1 4 5v19a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3z" />
      <path className={jar ? 'is-hit' : ''} d="M89 4h15v5h-15z" />
      <path d="M0 37h120" />
    </svg>
  );
}

/** P-02. One signal: a question forks into two readings, selection keeps one, generation writes from it. */
export function InferenceTraceDemo({ view }: { view: TileView }) {
  const { step, manual, replay } = useAutoSteps(DELAYS, view);
  const [a, b] = CANDIDATES;
  return (
    <DemoTile
      label={`Illustrative flow, select then generate: ${SAYS[step]}.`}
      announce={manual && step === DELAYS.length}
      control={<button type="button" className="tog__b tog__b--solo label" onClick={replay}>Replay</button>}
      note="B counted the jar too"
    >
      <div className={'flow' + [1, 2, 3, 4].map((s) => (step >= s ? ` s${s}` : '')).join('')}>
        <p className="flow__q">{QUESTION.text}</p>
        <div className="flow__fork flow__fork--out"><i /><i /><i /><i /><i /></div>
        <div className="flow__pair">
          {[a, b].map((c) => (
            <div key={c.id} className={`flow__card is-${c.id.toLowerCase()}`}>
              <Shelf jar={c.id === 'B'} />
              <p><span className="label">{c.id}</span> <b>“{c.text}”</b></p>
            </div>
          ))}
        </div>
        <div className="flow__fork flow__fork--in"><i /><i /><i /><i /><i /></div>
        <p className="flow__step is-sel"><span>Select</span><Swap on={step >= 3} a="…" b="A" /></p>
        <div className="flow__stem"><i /></div>
        <p className="flow__step is-gen"><span>Generate</span><Swap on={step >= 4} a="…" b={`“${a.text}”`} /></p>
      </div>
    </DemoTile>
  );
}
