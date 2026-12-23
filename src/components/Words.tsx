import { Fragment } from 'react';
import './Words.css';

/** A headline whose words can be moved one by one (see motion/Score.ts). Without the score it is ordinary text. */
export function Words({ lines }: { lines: string[] }) {
  return (
    <span className="words">
      {lines.map((l, i) => (
        <Fragment key={l}>
          {i > 0 && <> <br /></>}
          {l.split(' ').map((w, k) => (
            <Fragment key={k}>
              {k > 0 && ' '}
              <span className="w"><span className="w__i">{w}</span></span>
            </Fragment>
          ))}
        </Fragment>
      ))}
    </span>
  );
}
