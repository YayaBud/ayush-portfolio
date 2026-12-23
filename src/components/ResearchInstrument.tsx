import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COLS, ROWS, generatePatch, idx, type Cell } from '../simulations/retinalField';
import { analyse, POOL_REF } from '../simulations/anomalyDetection';
import { netradReported } from '../data/research';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { STORY_SHARE, STORY_STOPS, type Phase, type Story } from '../motion/ScrollTimeline';
import { smoother } from '../motion/Smoother';
import { DotCounter } from './DotCounter';
import { FIRST_SEED, PatchCanvas, type PinGeometry } from './PatchCanvas';
import './ResearchInstrument.css';

const f2 = (n: number) => n.toFixed(2);

const SAYS: Record<Phase, [string, string]> = {
  patch: ['A patch of retina.', 'Every square of dots is one cell. Three of the 448 cells are lesions.'],
  pooled: ['Average every cell into one score.', 'The three bad cells are 0.7% of that average, so it barely moves.'],
  missed: ['The patch passes, and all three are missed.', 'This is what a good aggregate score can hide.'],
  local: ['Now ask a different question.', 'Redraw what healthy tissue should look like, and keep only what that cannot explain.'],
  found: ['Three lesions, all found.', 'Same patch, same pixels. Only the way of looking changed.'],
};

/**
 * The pinned scene behind the hero. The retina's dots land as the patch; scrolling on averages it, shows what the
 * average hid, then strips it to the three cells that matter. React renders only when a readout changes.
 */
export function ResearchInstrument() {
  const reduced = useReducedMotion();
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pin = useRef<PinGeometry>({ heroH: 0, hold: 1 });
  const [seed, setSeed] = useState(FIRST_SEED);
  const [inspect, setInspect] = useState<Cell | null>(null);
  const [view, setView] = useState<{ phase: Phase; score: string; found: number }>({ phase: 'patch', score: '-.--', found: 0 });
  const analysis = useMemo(() => analyse(generatePatch(seed)), [seed]);
  const total = analysis.patch.anomalies.length;

  // where the pin starts and how long it holds
  useEffect(() => {
    const el = stage.current;
    const act = el?.parentElement;
    const lead = act?.querySelector<HTMLElement>('.act__lead');
    const hold = act?.querySelector<HTMLElement>('.act__spacer');
    if (!el || !act || !lead || !hold) return;
    const measure = () => {
      pin.current.heroH = lead.offsetHeight;
      pin.current.hold = Math.max(1, hold.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(act);
    ro.observe(lead);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // running average over the columns the front has crossed
  const scoreAt = useCallback(
    (pool: number) => {
      if (pool <= 0) return '-.--';
      const c = Math.min(COLS, Math.ceil(pool * (COLS + 5)));
      if (c >= COLS) return f2(analysis.globalWith);
      let s = 0;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < c; x++) s += analysis.residual[idx(x, y)];
      return f2(1 - s / (c * ROWS) / POOL_REF);
    },
    [analysis],
  );
  const onStory = useCallback(
    (s: Story) => {
      const cut = s.local * (COLS + 9) - 5;
      const found = analysis.detections.filter((d) => d.isLesion && cut > d.x + 1.5).length;
      const score = scoreAt(s.pool);
      setView((v) => (v.phase === s.phase && v.score === score && v.found === found ? v : { phase: s.phase, score, found }));
    },
    [analysis, scoreAt],
  );

  const goTo = (q: number) => smoother.go(pin.current.heroH + pin.current.hold * STORY_SHARE * q);

  const { phase, score, found } = view;
  const isLocal = phase === 'local' || phase === 'found';
  const passed = phase !== 'patch' && phase !== 'pooled';
  const ci = inspect ? idx(inspect.x, inspect.y) : 0;
  // the detector is a stand-in and not perfect: on a patch it gets wrong, say what it got
  const clean = analysis.hits === total && analysis.falseAlarms === 0;
  const [head, body] =
    phase === 'found' && !clean
      ? [`${analysis.hits} of ${total} lesions found${analysis.falseAlarms ? `, ${analysis.falseAlarms} false alarm` : ''}.`, 'A harder patch. The stand-in detector on this page is simple, and it shows.']
      : SAYS[phase];

  return (
    <section
      className="inst tone-instrument"
      data-tone="instrument"
      aria-labelledby="inst-h"
      ref={stage}
      // keyboard focus can get here while the hero is still in front of the scene: go through it first
      onFocus={() => window.scrollY < pin.current.heroH && window.scrollTo({ top: pin.current.heroH, behavior: 'auto' })}
    >
      <canvas ref={canvas} className="inst__c" aria-hidden="true" />
      <div className="wrap inst__in">
        <div className="inst__head">
          <h2 className="h2" id="inst-h">
            A tiny anomaly can disappear <br />
            inside a very good score.
          </h2>
          <p className="inst__say" aria-live="polite">
            <strong>{head}</strong> {body}
          </p>
        </div>

        <div className="lab">
          <div className="lab__bar label">
            <span><i className="lab__n">// 01</i> Experiment</span>
            <span className="lab__tag">Simulated<i> · not a trained model</i></span>
          </div>

          <div className="lab__patch">
            <PatchCanvas analysis={analysis} pin={pin} inspect={inspect} onInspect={setInspect} falling={seed === FIRST_SEED} onStory={onStory} canvas={canvas} />
          </div>

          <aside className="lab__side" aria-label="Readout">
            <div className={'lab__ro' + (isLocal ? ' is-past' : '')}>
              <p className="label">Average score</p>
              <DotCounter text={score} unit={7} instant={reduced} />
              <p className="label lab__v">{passed ? <b>Pass</b> : `Needs ${f2(analysis.passLine)}`}</p>
            </div>
            <div className={'lab__ro' + (isLocal ? ' is-live' : phase === 'missed' ? ' is-bad' : '')}>
              <p className="label">Lesions found</p>
              <DotCounter text={`${found}/${total}`} unit={7} instant={reduced} />
              <p className="label lab__v">{found === total ? <b>All of them</b> : phase === 'missed' ? <b>All missed</b> : isLocal ? 'Looking' : 'Not asked yet'}</p>
            </div>
            <div className="lab__ctl" role="group" aria-label="Way of looking">
              <button type="button" className="ctl" aria-pressed={passed && !isLocal} onClick={() => goTo(STORY_STOPS.average)}>Average</button>
              <button type="button" className="ctl" aria-pressed={isLocal} onClick={() => goTo(STORY_STOPS.local)}>Local</button>
              <button type="button" className="ctl" onClick={() => setSeed((s) => s + 1)}>New patch</button>
            </div>
          </aside>

          <div className="lab__foot">
            <p className="lab__cell mono">
              {inspect
                ? `Cell ${inspect.x + 1}, ${inspect.y + 1}: seen ${f2(analysis.patch.observed[ci])}, expected ${f2(analysis.recon[ci])}, unexplained ${f2(analysis.residual[ci])}`
                : 'Point at a cell to compare what is there with what a healthy retina would show.'}
            </p>
            <p className="lab__rep">
              <span className="label">Reported in P-03</span> On real microaneurysms, NetrAD leads all {netradReported.baselines} unsupervised baselines.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
