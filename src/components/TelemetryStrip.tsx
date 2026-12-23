import { profile } from '../data/profile';
import './TelemetryStrip.css';

/** Four ruled cells: who this is, at a glance. */
export function TelemetryStrip() {
  return (
    <ul className="tele label" role="list" aria-label="At a glance">
      {profile.telemetry.map((t) => (
        <li className={'tele__c' + (t.live ? ' is-live' : '')} key={t.k}>
          <span className="tele__k">{t.k}</span>
          <span className="tele__v">{t.text}</span>
        </li>
      ))}
    </ul>
  );
}
