import { useEffect, useRef, useState, type ComponentType, type RefObject } from 'react';
import type { Paper } from '../data/research';
import { copyText } from '../lib/clipboard';
import { motion } from '../motion/MotionEngine';
import { Swap } from './demos/DemoTile';
import type { TileView } from './demos/useAutoSteps';

const DETAILS = [
  ['Problem', 'problem'],
  ['Mechanism', 'mechanism'],
  ['Signal', 'signal'],
] as const;

export interface Demo {
  Demo: ComponentType<{ view: TileView }>;
  caption: string;
  tag: 'Illustrative' | 'Reported';
}

interface Props extends Demo {
  paper: Paper;
  index: number;
  /** called when this row comes to cover the middle of the screen */
  onCurrent: (index: number) => void;
}

const NAV = 56;

/** true while the row covers the line through the middle of the screen, which one row at a time does */
function useAtMiddle(ref: RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver((es) => setOn(es[es.length - 1].isIntersecting), { rootMargin: '-50% 0px -50% 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

/** is the tile in full between the nav and the bottom of the screen (or as much of it as a very short screen can hold)? */
function useTileView(ref: RefObject<HTMLElement | null>): TileView {
  const [view, setView] = useState<TileView>('ahead');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const full = Math.min(0.97, (0.8 * window.innerHeight) / el.getBoundingClientRect().height);
    const io = new IntersectionObserver(
      (es) => {
        const e = es[es.length - 1];
        setView(e.intersectionRatio >= full - 0.005 ? 'live' : e.boundingClientRect.top < NAV ? 'past' : 'ahead');
      },
      { rootMargin: `-${NAV}px 0px 0px 0px`, threshold: [0, 0.2, 0.4, 0.6, 0.8, full] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return view;
}

/** One row, the same for every paper: status, title, one finding, one sentence, actions; beside it one demonstration. */
export function ResearchPaper({ paper, index, onCurrent, Demo, caption, tag }: Props) {
  const row = useRef<HTMLElement>(null);
  const fig = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const cancel = useRef<() => void>(undefined);
  useEffect(() => () => cancel.current?.(), []);

  const current = useAtMiddle(row);
  const seen = useTileView(fig);
  const view = seen === 'live' && !current ? 'ahead' : seen;
  useEffect(() => {
    if (current) onCurrent(index);
  }, [current, index, onCurrent]);

  const copy = async () => {
    const ok = await copyText(paper.bibtex);
    setCopied(ok ? 'ok' : 'fail');
    cancel.current?.();
    cancel.current = motion.after(2200, () => setCopied('idle'));
  };

  const id = paper.id.toLowerCase();
  const { finding, links } = paper;

  return (
    <article className="paper" id={id} ref={row} tabIndex={-1} aria-labelledby={`${id}-t`}>
      <p className={`paper__chip is-${paper.status}`}>
        <span className="paper__n label" aria-hidden="true">//0{index + 1}</span>
        <span className="paper__state">
          <i aria-hidden="true" />
          <span><b>{paper.state}</b>{paper.at && ` · ${paper.at}`}</span>
        </span>
      </p>

      <div className="paper__text">
        <h3 className="paper__title" id={`${id}-t`}>{paper.title}</h3>
        <p className="paper__authors">
          {paper.authors.map((a, i) => (
            <span key={a}>
              {i > 0 && ', '}
              {a.includes('Chaudhary') ? <b>{a}</b> : a}
            </span>
          ))}
        </p>
        {finding.n ? (
          <p className="paper__find">
            <span className="paper__num"><b data-n={finding.n}>{finding.n}</b> {finding.of}</span> <span>{finding.text}</span>
          </p>
        ) : (
          <p className="paper__find paper__find--text">{finding.text}</p>
        )}
        <p className="paper__sum">{paper.summary}</p>

        <div className="paper__act">
          <a href={links.pdfRequest}>Request PDF</a>
          {links.code && <a href={links.code.href} target="_blank" rel="noopener noreferrer">{links.code.label}</a>}
          <button type="button" onClick={copy}>
            <Swap on={copied !== 'idle'} a="Copy BibTeX" b={copied === 'fail' ? 'Copy failed' : 'Copied'} />
          </button>
          <button type="button" className="paper__more-b" aria-expanded={open} aria-controls={`${id}-more`} onClick={() => setOpen(!open)}>
            Details <i aria-hidden="true">{open ? '−' : '+'}</i>
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied === 'ok' ? 'BibTeX copied to clipboard' : copied === 'fail' ? 'Copy failed' : ''}
          </span>
        </div>
      </div>

      <dl className="paper__more" id={`${id}-more`} hidden={!open}>
        {DETAILS.map(([label, key]) => (
          <div key={key}>
            <dt className="label">{label}</dt>
            <dd>{paper.details[key]}</dd>
          </div>
        ))}
        <div>
          <dt className="label">Status</dt>
          <dd>{paper.venue}. {paper.statusNote}</dd>
        </div>
      </dl>

      <figure className="paper__fig" ref={fig}>
        <figcaption>
          <span>{caption}</span>
          <span className="label">{tag}</span>
        </figcaption>
        <Demo view={view} />
      </figure>
    </article>
  );
}
