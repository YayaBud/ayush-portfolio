import { useEffect, useRef, useState, type RefObject } from 'react';

/** True while the element is on (or near) screen AND the tab is visible. Simulations gate their clocks on this. */
export function useViewportActivity<T extends Element>(ref: RefObject<T | null>, margin = '160px'): boolean {
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(() => !document.hidden);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    const onVis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [ref, margin]);

  return inView && visible;
}

/** Fires true once, the first time the element enters the viewport. */
export function useSeenOnce<T extends Element>(ref: RefObject<T | null>, threshold = 0.25, margin = '0px'): boolean {
  const [seen, setSeen] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || done.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          done.current = true;
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, threshold, margin]);
  return seen;
}
