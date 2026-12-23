import { useRef } from 'react';
import { profile } from '../data/profile';
import { EyeCloud } from './EyeCloud';
import { TelemetryStrip } from './TelemetryStrip';
import './EditorialHero.css';

/** Elements marked are measured by the artwork, which fades its dots away from them. */
export function EditorialHero({ introDone }: { introDone: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const a = profile.announcement;
  const [pre, post] = a.title.split(a.highlight);

  return (
    <section className="hero tone-paper" id="top" data-tone="paper" ref={heroRef}>
      <EyeCloud heroRef={heroRef} play={introDone} />

      <div className="hero__head">
        <p className="label hero__eyebrow">
          [ Research & systems engineering<i> · {profile.location}</i> ]
        </p>
        <h1 className="h-display hero__h1">
          <span className="hero__l"><i>Models</i> <i>that</i> <i>spot</i></span>{' '}
          <span className="hero__l"><i>the</i> <i className="is-tiny">tiny</i> <i>stuff.</i></span>
        </h1>
      </div>

      <div className="hero__foot">
        <div className="hero__copy">
          <p className="hero__lead">
            <strong>{profile.heroLead}</strong> {profile.heroSupport}
          </p>
          <div className="hero__actions">
            <a className="btn" href="#research">
              Explore research <span className="btn__arr btn__arr--down">↓</span>
            </a>
            <a className="btn btn--ghost" href="#contact">
              Write to me <span className="btn__arr">→</span>
            </a>
          </div>
        </div>

        <div className="hero__note">
          <div className="hero__note-top label">
            <span className="sq" aria-hidden="true" /> <span>{a.venue}</span>
            <span className="hero__note-rule" aria-hidden="true" />
          </div>
          <a className="hero__note-link" href={a.href}>
            {pre}
            <span className="mark">{a.highlight}</span>
            {post} <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>

      <TelemetryStrip />
    </section>
  );
}
