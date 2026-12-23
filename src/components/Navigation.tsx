import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { profile } from '../data/profile';
import { useTheme } from '../hooks/useTheme';
import { useMotionPaused } from '../hooks/useMotionPaused';
import { motion } from '../motion/MotionEngine';
import { Mark } from './Mark';
import './Navigation.css';

const TONES = ['tone-paper', 'tone-instrument'] as const;

const PauseIcon = ({ paused }: { paused: boolean }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
    {paused ? <path d="M4.5 2.5v11l9-5.5z" /> : <path d="M4 3h2.5v10H4zM9.5 3H12v10H9.5z" />}
  </svg>
);
/** a disc, half inked: which half says which polarity is on */
const ToneIcon = ({ dark }: { dark: boolean }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d={dark ? 'M8 2.25a5.75 5.75 0 0 0 0 11.5z' : 'M8 2.25a5.75 5.75 0 0 1 0 11.5z'} fill="currentColor" />
  </svg>
);

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <a className="nav__brand" href="#top" aria-label={`${profile.name}, back to top`} onClick={onClick}>
      <Mark />
      <span className="nav__word">/{profile.handle}/</span>
    </a>
  );
}

export function Navigation() {
  const [theme, toggle] = useTheme();
  const paused = useMotionPaused();
  const [active, setActive] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // The strip wears the colour of the surface directly under its lower edge, so it changes the moment a section
  // touches it. Ground and text change in the same class swap, outside React and with no transition: there is no
  // in-between frame. Set before the first paint, then on every frame that scrolls.
  useLayoutEffect(() => {
    const nav = navRef.current!;
    const check = () => {
      const tone = (
        document
          .elementsFromPoint(window.innerWidth / 2, nav.offsetHeight + 2)
          .find((e) => (e as HTMLElement).dataset?.tone) as HTMLElement | undefined
      )?.dataset.tone;
      if (tone && !nav.classList.contains(`tone-${tone}`)) {
        nav.classList.remove(...TONES);
        nav.classList.add(`tone-${tone}`);
      }
      // the section being read: the lowest one whose top is above the reading line, 35% down the screen
      const line = window.innerHeight * 0.35;
      let cur: string | null = null;
      let best = -Infinity;
      for (const l of profile.nav) {
        const top = document.getElementById(l.href.slice(1))?.getBoundingClientRect().top;
        if (top !== undefined && top <= line && top > best) {
          best = top;
          cur = l.href;
        }
      }
      setActive(cur);
    };
    nav.classList.add('tone-paper');
    check();
    return motion.register(check, { hz: 20, onScroll: true, label: 'nav-spy' });
  }, []);

  // the sheet is a native modal dialog: Escape, focus trap, inert page and focus return come with it
  const show = () => {
    const d = sheet.current!;
    d.classList.remove(...TONES);
    d.classList.add(navRef.current!.classList.contains('tone-instrument') ? 'tone-instrument' : 'tone-paper');
    d.showModal();
    setOpen(true);
  };
  const close = () => sheet.current?.close();
  useEffect(() => {
    if (!open) return;
    // a rotated tablet has the full strip: do not leave it behind an invisible modal
    const wide = window.matchMedia('(min-width: 860px)');
    const shut = () => wide.matches && close();
    wide.addEventListener('change', shut);
    return () => wide.removeEventListener('change', shut);
  }, [open]);

  const dark = theme === 'dark';
  const motionLabel = paused ? 'Resume motion' : 'Pause motion';
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const flipMotion = () => motion.setPaused(!paused);

  return (
    <header className="nav" ref={navRef}>
      <a className="skip" href="#main">Skip to content</a>
      <Brand />
      <span className="nav__rule" aria-hidden="true" />
      <nav className="nav__links" aria-label="Sections">
        {profile.nav.map((l) => (
          <a key={l.href} href={l.href} aria-current={active === l.href ? 'location' : undefined}>{l.label}</a>
        ))}
      </nav>
      <span className="nav__rule nav__rule--2" aria-hidden="true" />
      <div className="nav__right">
        <button type="button" className="nav__icon" onClick={flipMotion} aria-label={motionLabel} title={motionLabel}>
          <PauseIcon paused={paused} />
        </button>
        <button type="button" className="nav__icon" onClick={toggle} aria-label={themeLabel} title={themeLabel}>
          <ToneIcon dark={dark} />
        </button>
        {profile.cv && <a className="nav__cv" href={profile.cv} download={profile.cvFile}>Download CV ↓</a>}
        <button type="button" className="nav__menu" aria-haspopup="dialog" aria-expanded={open} onClick={show}>Menu</button>
      </div>

      <dialog ref={sheet} className="nav__sheet" aria-label="Menu" onClose={() => setOpen(false)}>
        <div className="nav__sheet-top">
          <Brand onClick={close} />
          <span className="nav__rule" aria-hidden="true" />
          <button type="button" className="nav__menu" onClick={close}>Close</button>
        </div>
        <ol className="nav__list" role="list">
          {profile.nav.map((l) => (
            <li key={l.href}>
              <a href={l.href} onClick={close} aria-current={active === l.href ? 'location' : undefined}>
                <span className="nav__n mono" aria-hidden="true">{l.n}</span>
                {l.label}
              </a>
            </li>
          ))}
        </ol>
        <div className="nav__sheet-foot">
          {profile.cv && <a className="nav__sheet-cv" href={profile.cv} download={profile.cvFile}>Download CV <span aria-hidden="true">↓</span></a>}
          <button type="button" onClick={flipMotion}><PauseIcon paused={paused} />{motionLabel}</button>
          <button type="button" onClick={toggle}><ToneIcon dark={dark} />{dark ? 'Light theme' : 'Dark theme'}</button>
        </div>
      </dialog>
    </header>
  );
}
