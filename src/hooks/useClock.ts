import { useEffect, useState } from 'react';
import { profile } from '../data/profile';

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: profile.timeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const now = () => fmt.format(new Date());

/** HH:MM:SS in Asia/Kolkata, ticking once per second. Pauses while the tab is hidden. */
export function useClock(): string {
  const [t, setT] = useState(now);
  useEffect(() => {
    let id = 0;
    const start = () => {
      setT(now());
      id = window.setInterval(() => setT(now()), 1000);
    };
    const stop = () => window.clearInterval(id);
    const onVis = () => {
      stop();
      if (!document.hidden) start();
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return t;
}
