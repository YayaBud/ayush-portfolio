import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { games } from '../data/games';
import type { Reel } from '../games/reel';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { motion } from '../motion/MotionEngine';
import { useMedia } from './builds/pixels';
import { useTheme } from '../hooks/useTheme';
import { SectionIndex } from './SectionIndex';
import { Words } from './Words';
import './GameReel.css';

const p2 = (n: number) => String(n).padStart(2, '0');

/**
 * One screen of characters, eight games. The scroll moves through the years; the characters of each game fly over
 * and become the next. The engine (src/games) is a separate file, fetched when the section comes near.
 */
export function GameReel() {
  const reel = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef<Reel | null>(null);
  const reduced = useReducedMotion();
  const [theme] = useTheme();
  const [at, setAt] = useState(0);
  const [size, setSize] = useState('');
  const [state, setState] = useState<'wait' | 'on' | 'none'>('wait');

  useEffect(() => {
    const el = reel.current!;
    let gone = false;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        import('../games/reel')
          .then(({ mountReel }) => new Promise<typeof mountReel>((r) => motion.whenQuiet(() => r(mountReel), () => el.getBoundingClientRect().top < window.innerHeight * 1.8)))
          .then((mountReel) => {
            if (gone) return;
            run.current = mountReel({
              reel: el,
              screen: screen.current!,
              field: field.current!,
              canvas: canvas.current!,
              still: reduced || document.documentElement.dataset.ground !== 'on',
              onShow: setAt,
              onReady: (ok) => setState(ok ? 'on' : 'none'),
              onSize: (c, r) => setSize(c ? `${c} × ${r}` : ''),
            });
            if (!run.current) setState('none');
          })
          .catch(() => setState('none'));
      },
      { rootMargin: '4200px 0px' },
    );
    io.observe(el);
    return () => {
      gone = true;
      io.disconnect();
      run.current?.dispose();
      run.current = null;
    };
  }, [reduced]);
  useEffect(() => run.current?.recolour(), [theme]);

  const go = (i: number) => {
    if (run.current) run.current.go(i);
    else setAt(i);
  };
  const touch = useMedia('(pointer: coarse)');
  const g = games[at];
  return (
    <section className="games tone-instrument section" id="games" data-tone="instrument" aria-labelledby="games-h">
      <div className="wrap">
        <SectionIndex n="04" name="Games" meta={`${games.length} GAMES · 2022 – 2026`} />
        <div className="sh">
          <h2 className="h2" id="games-h">
            <Words lines={['One idea, hopping', 'from game to game.']} />
          </h2>
          <p>
            <strong>You are the @.</strong> Every game I made led to the next. Here they are as text, oldest first, and each one plays.
          </p>
        </div>
      </div>

      <div className="reel" ref={reel} data-state={state} style={{ '--n': games.length } as CSSProperties}>
        <div className="reel__screen" ref={screen}>
          <canvas ref={canvas} className="reel__c" aria-hidden="true" />
          <p className="wrap reel__bar label" aria-hidden="true">
            <span>{size && <>{size}<i> characters</i></>}</span>
            <span>{!size ? '' : reduced ? 'Redrawn in text' : touch ? g.hint.replace('click', 'tap') : g.hint}</span>
          </p>
          <div
            className="reel__field"
            ref={field}
            tabIndex={state === 'on' && !reduced ? 0 : undefined}
            role={reduced ? 'img' : 'application'}
            aria-label={`${g.name}, redrawn in text. ${reduced ? '' : `${g.hint}. Arrow keys move, space acts, Escape lets go.`}`}
          />
          <div className="wrap reel__cap">
            <div className="reel__what" key={g.id}>
              <h3 className="reel__name">{g.name}</h3>
              <p className="reel__made mono">{g.when} · {g.made}</p>
            </div>
            <div className="reel__say" key={`${g.id}-s`} aria-live="polite">
              <p className="reel__adds mono">+ {g.adds}</p>
              <p className="reel__line">{g.line}</p>
            </div>
            <p className="reel__link">
              {g.repo ? <a className="tlink" href={g.repo} target="_blank" rel="noopener noreferrer">Repository ↗</a> : <span className="label dim">{g.where}</span>}
            </p>
            <div className="hops" style={{ '--i': at } as CSSProperties}>
              <span className="hops__at mono" aria-hidden="true"><i key={at}>@</i></span>
              <ol role="list">
                {games.map((x, i) => (
                  <li key={x.id}>
                    <button type="button" className="hops__b" aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}>
                      <span className="hops__n mono" aria-hidden="true">{p2(i + 1)}</span>
                      <span className="hops__t">{x.name}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
