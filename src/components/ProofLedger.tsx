import { useEffect, useRef, useState } from 'react';
import { games } from '../data/games';
import { record, builds } from '../data/projects';
import { papers, netradReported } from '../data/research';
import { motion } from '../motion/MotionEngine';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSeenOnce } from '../hooks/useViewportActivity';
import { DotCounter } from './DotCounter';
import { SectionIndex } from './SectionIndex';
import { Words } from './Words';
import './ProofLedger.css';

interface Cell {
  n: number;
  label: string;
  line: string;
}

/** everything on the two lists above, counted once: some builds are also games */
const made = new Set([...builds.map((b) => b.title), ...games.map((g) => g.name)].map((s) => s.replace(/\s/g, '').toLowerCase()));

const CELLS: Cell[] = [
  { n: papers.length, label: 'First-author papers', line: 'Two accepted, two submitted, one in preparation' },
  { n: netradReported.baselines, label: 'Rival methods beaten by NetrAD', line: 'On microaneurysms, on all three datasets' },
  { n: made.size, label: 'Systems, games and hardware built', line: 'From galaxies in C++ to a car in the browser' },
  { n: record.hackathons.length, label: 'Top-four hackathon finishes', line: `${record.hackathons.map((h) => h.place).join(', ')}: one of each` },
];

const p2 = (n: number) => String(n).padStart(2, '0');

/** The panel is dark until it is on screen, then its number switches on: the last one is lit within 400 ms. */
function LedgerCell({ cell, seen, reduced, index }: { cell: Cell; seen: boolean; reduced: boolean; index: number }) {
  const [text, setText] = useState(reduced ? p2(cell.n) : '  ');
  useEffect(() => {
    if (!seen) return;
    if (reduced || !index) return setText(p2(cell.n));
    return motion.after(index * 40, () => setText(p2(cell.n)));
  }, [seen, reduced, cell.n, index]);
  return (
    <li className="led__c">
      <div className="led__num" data-n={p2(cell.n)} aria-hidden="true">
        <DotCounter text={text} unit={14} instant={reduced} />
      </div>
      <p className="led__label">
        <span className="sr-only">{cell.n} </span>
        {cell.label}
      </p>
      <p className="led__line">{cell.line}</p>
    </li>
  );
}

export function ProofLedger() {
  const ref = useRef<HTMLUListElement>(null);
  const seen = useSeenOnce(ref, 0.45);
  const reduced = useReducedMotion();
  const x = record.experience;
  return (
    <section className="led tone-paper section sheet" id="record" data-tone="paper" aria-labelledby="led-h">
      <div className="wrap">
        <SectionIndex n="05" name="Track record" />
        <h2 className="h2 led__h2" id="led-h"><Words lines={['The count so far.']} /></h2>

        <ul className="led__grid" ref={ref} role="list">
          {CELLS.map((c, i) => (
            <LedgerCell key={c.label} cell={c} seen={seen} reduced={reduced} index={i} />
          ))}
        </ul>

        {/* same four columns: the job takes two, the placements take two */}
        <div className="led__base">
          <div className="led__xp">
            <h3 className="h3">{x.org}</h3>
            <p>{x.role}</p>
            <p className="dim">{x.when}</p>
          </div>
          <p className="led__body">{x.body}</p>
          <ol className="led__hk" role="list">
            {record.hackathons.map((h) => (
              <li key={h.name}>
                <span className="led__pl">{h.place}</span>
                <span className="led__hn">{h.name}</span>
                <span className="led__note">{h.note}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
