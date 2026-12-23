import type { ReactNode, RefObject } from 'react';
import type { BuildModule } from '../../data/projects';

interface Props {
  m: BuildModule;
  hostRef: RefObject<HTMLElement | null>;
  preview: ReactNode;
  controls: ReactNode;
  readout: ReactNode;
  legend: ReactNode;
  children?: ReactNode;
}

/** One column of the printed catalogue. Rows are subgrid-aligned across all four modules. */
export function ModuleFrame({ m, hostRef, preview, controls, readout, legend, children }: Props) {
  return (
    <article className="mod" aria-labelledby={`mod-${m.id}`} ref={hostRef}>
      <header className="mod__id">
        <span className="mod__slash mono" aria-hidden="true">// {m.id}</span>
        <span className="label label--s dim">{m.project}</span>
      </header>
      <h3 className="h3 mod__t" id={`mod-${m.id}`}>{m.title}</h3>
      <p className="mod__d">{m.blurb}</p>
      <ul className="mod__facts label label--s dim" role="list">
        {m.details.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      <div className="mod__prev">{preview}</div>
      <div className="mod__ctl">
        <div className="mod__btns">{controls}</div>
        <div className="mod__read mono">{readout}</div>
      </div>
      <p className="mod__leg label label--s dim">{legend}</p>
      <footer className="mod__foot">
        <p className="mod__honest label label--s">{m.honesty}</p>
        {m.repo ? (
          <a className="tlink" href={m.repo} target="_blank" rel="noopener noreferrer">{m.repoLabel} ↗</a>
        ) : (
          <span className="label label--s faint">{m.repoLabel}</span>
        )}
      </footer>
      {children}
    </article>
  );
}
