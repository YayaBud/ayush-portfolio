import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const listeners = new Set<() => void>();

export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** a short stepped curtain in the outgoing polarity's paper colour lifts off the new one; nothing is reset beneath it */
function curtain(old: string) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.reduceMotion) return;
  const el = document.createElement('div');
  el.className = 'polarity-curtain';
  el.style.background = old;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 320);
}

export function setTheme(t: Theme) {
  const root = document.documentElement;
  curtain(getComputedStyle(root).getPropertyValue('--paper').trim() || '#f1f0ec');
  // suspend transitions for the switch itself so no element is caught half-way between polarities
  root.classList.add('theme-switching');
  window.setTimeout(() => root.classList.remove('theme-switching'), 80);
  root.dataset.theme = t;
  try {
    localStorage.setItem('theme', t);
  } catch {
    /* private mode: preference simply won't persist */
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#161714' : '#F1F0EC');
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Reactive theme; canvases that cache colours subscribe through this to redraw on polarity change. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme);
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')] as const;
}

/** Read a resolved CSS colour token off an element (canvas code cannot use var()). */
export function cssVar(name: string, el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}
