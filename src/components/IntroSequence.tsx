import { useEffect } from 'react';
import { prefersReducedMotion } from '../hooks/useReducedMotion';

/** the first dot stands alone at least this long, and at most until the fonts are in */
const MIN_MS = 360;
const MAX_MS = 1100;

/**
 * The opening. index.html paints one dot before any script has loaded; it pulses while the page gets ready, then
 * bursts, and everything on the page comes out of it (the eye in EyeCloud, the words in EditorialHero.css, both
 * keyed to `html[data-entry]`). It never plays when the page opens further down or with reduced motion.
 */
export function IntroSequence({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const root = document.documentElement;
    const boot = document.querySelector<HTMLElement>('.boot');
    const finish = () => {
      root.dataset.entry = 'done';
      boot?.remove();
    };
    if (!boot || prefersReducedMotion() || window.scrollY > 120 || (location.hash && location.hash !== '#top') || root.dataset.ground !== 'on') {
      finish();
      onDone();
      return;
    }
    let dead = false;
    let end = 0;
    root.dataset.entry = 'wait';
    const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    Promise.all([wait(MIN_MS), Promise.race([document.fonts.ready, wait(MAX_MS)])]).then(() => {
      if (dead) return;
      root.dataset.entry = 'run';
      onDone();
      // the eye's own dots start from this very point: the drawn one can go
      const dot = boot.firstElementChild as HTMLElement;
      boot.style.background = 'transparent';
      dot.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9)', offset: 0.35 }, { transform: 'scale(0)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished.then(() => boot.remove(), () => {});
      end = window.setTimeout(finish, 3000);
    });
    // nobody has to wait for it: any scroll finishes the words at once (the eye speeds up by itself)
    const skip = () => root.dataset.entry === 'run' && window.scrollY > 40 && finish();
    window.addEventListener('scroll', skip, { passive: true });
    return () => {
      dead = true;
      window.clearTimeout(end);
      window.removeEventListener('scroll', skip);
    };
  }, [onDone]);
  return null;
}
