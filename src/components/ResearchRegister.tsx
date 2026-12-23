import { useState, type MouseEvent } from 'react';
import { papers } from '../data/research';
import { prefersReducedMotion } from '../hooks/useReducedMotion';
import { Words } from './Words';
import { SectionIndex } from './SectionIndex';
import { ResearchPaper, type Demo } from './ResearchPaper';
import { GqaLeaderboard } from './demos/GqaLeaderboard';
import { InferenceTraceDemo } from './demos/InferenceTraceDemo';
import { BenchmarkStrip } from './demos/BenchmarkStrip';
import { LookTwiceDemo } from './demos/LookTwiceDemo';
import { PaintDemo } from './demos/PaintDemo';
import './ResearchRegister.css';

/** one demonstration per paper, in the papers' order */
const DEMOS: readonly Demo[] = [
  { Demo: PaintDemo, caption: 'Paint the lesion, keep the answer', tag: 'Reported' },
  { Demo: BenchmarkStrip, caption: 'Same 15 methods, two scores', tag: 'Reported' },
  { Demo: LookTwiceDemo, caption: 'Look, zoom in, look again', tag: 'Illustrative' },
  { Demo: GqaLeaderboard, caption: 'Same answers, two scoring rules', tag: 'Illustrative' },
  { Demo: InferenceTraceDemo, caption: 'Pick the evidence, then write', tag: 'Illustrative' },
];

const toRow = (e: MouseEvent, id: string) => {
  const row = document.getElementById(id);
  if (!row) return;
  // centred, so the row that was asked for is also the row that counts as being read
  e.preventDefault();
  row.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  row.focus({ preventScroll: true });
};

export function ResearchRegister() {
  const [current, setCurrent] = useState(0);
  return (
    <section className="reg tone-paper section sheet" id="research" data-tone="paper" aria-labelledby="reg-h">
      <div className="wrap">
        <SectionIndex n="02" name="Research" />
        <header className="sh">
          <h2 className="h2" id="reg-h">
            <Words lines={['What changes when you', 'look more closely?']} />
          </h2>
          <p>
            <strong>Five papers, first author on every one.</strong> Three find disease that is easy to miss. Two change how
            small AI models are judged, and how they answer.
          </p>
        </header>
        <div className="reg__grid">
          <nav className="reg__idx" aria-label="Papers">
            <ol>
              {papers.map((p, i) => (
                <li key={p.id}>
                  <a href={`#${p.id.toLowerCase()}`} aria-current={i === current ? 'true' : undefined} onClick={(e) => toRow(e, p.id.toLowerCase())}>
                    <span className="reg__n label" aria-hidden="true">//0{i + 1}</span>
                    <span className="reg__name">{p.short}</span>
                    <span className="reg__state">{p.state}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="reg__rows">
            {papers.map((p, i) => (
              <ResearchPaper key={p.id} paper={p} index={i} onCurrent={setCurrent} {...DEMOS[i]} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
