import { useSyncExternalStore } from 'react';

const query = '(prefers-reduced-motion: reduce)';
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(query);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

// `?reduce-motion` previews the reduced-motion behaviour without changing the OS setting
export const forced = () => new URLSearchParams(window.location.search).has('reduce-motion');

export const prefersReducedMotion = () => forced() || window.matchMedia(query).matches;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}
