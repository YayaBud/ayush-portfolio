import { useCallback, useRef, useState } from 'react';
import { modules } from '../../data/projects';
import { BATCH, GPU_GB, TOTAL, createJob, etaSeconds, finished, stepJob, throughput, vram, type Job } from '../../simulations/evaluationQueue';
import { useMotionPaused } from '../../hooks/useMotionPaused';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useSimulationClock } from '../../hooks/useSimulationClock';
import { useViewportActivity } from '../../hooks/useViewportActivity';
import { AsciiCanvas, fontFor, type Palette } from './AsciiCanvas';
import { ModuleFrame } from './ModuleFrame';

const MCOLS = 30;
const MROWS = TOTAL / MCOLS; // 8: 1 cell = 1 evaluation
const HZ = 8;
const TIME_SCALE = 500; // simulated ms per tick
const POPULATE = 24; // queue cells filled per tick while the batch is assembled
const HOLD_TICKS = 56; // the finished batch stays on screen this long before the next one is queued
const fmtEta = (s: number | null) => (s === null ? '—' : s >= 60 ? `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}s` : `${Math.round(s)}s`);

export function EvalModule() {
  const m = modules[3];
  const host = useRef<HTMLDivElement>(null);
  const active = useViewportActivity(host);
  const reduced = useReducedMotion();
  const paused = useMotionPaused();
  const batchNo = useRef(1);
  const job = useRef<Job>(createJob(21));
  const queued = useRef(reduced ? TOTAL : 0);
  const hold = useRef(0);
  const [v, setV] = useState(0);
  const [running, setRunning] = useState(!reduced);
  const [auto, setAuto] = useState(!reduced);
  const autoRef = useRef(!reduced);
  const summary = useRef<string | null>(null);

  useSimulationClock(
    () => {
      const j = job.current;
      if (queued.current < TOTAL) {
        // queue population: the samples arrive before anything is dispatched
        queued.current = Math.min(TOTAL, queued.current + POPULATE);
        setV((n) => n + 1);
        return;
      }
      if (finished(j)) {
        // hold the summary for reading, then queue the next illustrative batch
        if (autoRef.current && ++hold.current > HOLD_TICKS) {
          batchNo.current++;
          job.current = createJob(20 + batchNo.current);
          queued.current = 0;
          hold.current = 0;
          summary.current = null;
        }
        setV((n) => n + 1);
        return;
      }
      stepJob(j, TIME_SCALE);
      if (finished(j)) {
        summary.current = `batch ${String(batchNo.current).padStart(2, '0')} · ${TOTAL} samples · ${((j.right / TOTAL) * 100).toFixed(1)}% correct · ${(j.t / 1000).toFixed(0)} s simulated`;
        if (!autoRef.current) setRunning(false);
      }
      setV((n) => n + 1);
    },
    HZ,
    active && running && !paused && !(finished(job.current) && !autoRef.current),
  );

  const draw = useCallback((g: CanvasRenderingContext2D, cw: number, ch: number, p: Palette) => {
    const j = job.current;
    const fs = Math.min(cw * 1.05, ch * 0.78);
    g.font = fontFor(fs);
    for (let i = 0; i < TOTAL; i++) {
      const x = i % MCOLS;
      const y = Math.floor(i / MCOLS);
      if (i >= queued.current) continue;
      const cx = (x + 0.5) * cw;
      const cy = (y + 0.5) * ch;
      const s = j.state[i];
      let glyph = '·';
      g.globalAlpha = i >= queued.current - POPULATE ? 1 : 0.4;
      g.fillStyle = i >= queued.current - POPULATE && queued.current < TOTAL ? p.review : p.fg3;
      if (s === 1) {
        glyph = '>';
        g.fillStyle = p.review;
        g.globalAlpha = 1;
      } else if (s === 2) {
        glyph = '█';
        g.fillStyle = p.accent;
        g.globalAlpha = 0.9;
      } else if (s === 3) {
        glyph = '×';
        g.fillStyle = p.bad;
        g.globalAlpha = 1;
      }
      g.fillText(glyph, cx, cy);
    }
    g.globalAlpha = 1;
  }, []);

  const j = job.current;
  const tp = throughput(j);
  const mem = vram(j);
  const pct = Math.round((j.done / TOTAL) * 100);
  const bar = '█'.repeat(Math.round(pct / 5)) + '░'.repeat(20 - Math.round(pct / 5));
  const tail = j.log.slice(-5);
  const populating = queued.current < TOTAL;
  const state = populating ? 'QUEUEING' : finished(j) ? 'COMPLETE' : running && !paused ? 'EVALUATING' : 'PAUSED';

  return (
    <ModuleFrame
      m={m}
      hostRef={host}
      preview={
        <div className="evalp">
          <AsciiCanvas cols={MCOLS} rows={MROWS} cellH={17} version={v} label={`Evaluation batch ${batchNo.current}: ${j.done} of ${TOTAL} samples complete, ${j.right} correct.`} draw={draw} />
          <ol className="evalp__log mono" aria-label="Evaluation log">
            {finished(j) && summary.current ? (
              <li className="evalp__sum">{summary.current}</li>
            ) : (
              <>
                {tail.length === 0 && <li className="dim">{populating ? `queueing ${queued.current}/${TOTAL} samples…` : `idle · ${TOTAL} samples queued`}</li>}
                {tail.map((r) => (
                  <li key={`${batchNo.current}-${r.i}`} className={r.ok ? '' : 't-bad'}>
                    eval {String(r.i).padStart(3, '0')} {String(r.ms).padStart(4, ' ')}ms {r.ok ? '✓' : '✗'}
                  </li>
                ))}
              </>
            )}
          </ol>
        </div>
      }
      controls={
        <>
          <button
            type="button"
            className="ctl"
            aria-pressed={running}
            disabled={finished(j) && !auto}
            onClick={() => {
              if (finished(job.current)) return;
              setRunning((r) => !r);
              if (running) {
                autoRef.current = false;
                setAuto(false);
              }
            }}
          >
            {running ? 'Pause' : j.done ? 'Resume' : 'Run Batch'}
          </button>
          <button
            type="button"
            className="ctl"
            onClick={() => {
              autoRef.current = false;
              setAuto(false);
              batchNo.current = 1;
              job.current = createJob(21);
              queued.current = reduced ? TOTAL : 0;
              hold.current = 0;
              summary.current = null;
              setRunning(false);
              setV((n) => n + 1);
            }}
          >
            Reset
          </button>
          <button
            type="button"
            className="ctl"
            aria-pressed={auto}
            onClick={() => {
              const on = !autoRef.current;
              autoRef.current = on;
              setAuto(on);
              if (on) setRunning(true);
            }}
          >
            Auto
          </button>
        </>
      }
      readout={
        <>
          <span className={'mod__mode' + (running && !paused && !finished(j) ? ' is-auto' : '')}>{auto ? 'AUTO' : 'MANUAL'} · b{String(batchNo.current).padStart(2, '0')} · {state}</span>
          <span>{bar} {pct}%</span>
          <span>{tp.toFixed(1)}/s</span>
          <span>eta {fmtEta(etaSeconds(j))}</span>
          <span>vram {mem.job.toFixed(1)}G · card {mem.total.toFixed(0)}/{GPU_GB}G</span>
          <span>✓{j.right} ×{j.done - j.right} · b{Math.min(BATCH, j.active.length)}</span>
        </>
      }
      legend={
        <>
          <b>·</b> queued · <b>&gt;</b> active · <b>█</b> correct · <b>×</b> wrong · 1 cell = 1 evaluation · illustrative telemetry
        </>
      }
    />
  );
}
