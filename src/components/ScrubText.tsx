import { Fragment, useRef } from 'react';
import { useScrollStep } from '../hooks/useScrollStep';
import './ScrubText.css';

interface Props {
  /** one string per line; the lines are the headline's own breaks */
  lines: string[];
}

/**
 * A statement that comes into ink as it is read: every word starts in the quiet grey and is set
 * in full ink, one word at a time, as the headline climbs the screen. Colour only, no motion,
 * and the words are ordinary inline text, so assistive tech reads the sentence as written.
 */
export function ScrubText({ lines }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const words = lines.map((l) => l.split(' '));
  const total = words.reduce((n, l) => n + l.length, 0);
  const step = useScrollStep(ref, total);
  let k = 0;
  return (
    <span className="scrub" ref={ref}>
      {words.map((line, li) => (
        <Fragment key={li}>
          {li > 0 && <> <br /></>}
          {line.map((w, wi) => {
            const on = k++ < step;
            return (
              <Fragment key={wi}>
                {wi > 0 && ' '}
                <span className={on ? 'scrub__w is-ink' : 'scrub__w'}>{w}</span>
              </Fragment>
            );
          })}
        </Fragment>
      ))}
    </span>
  );
}
