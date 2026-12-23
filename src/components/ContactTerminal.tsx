import { useEffect, useRef, useState } from 'react';
import { intents, mailto, type Intent } from '../data/contact';
import { profile } from '../data/profile';
import { copyText } from '../lib/clipboard';
import { useMotionPaused } from '../hooks/useMotionPaused';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSeenOnce } from '../hooks/useViewportActivity';
import { motion } from '../motion/MotionEngine';
import { FindTheDot } from './FindTheDot';
import { HalftoneEdge } from './HalftoneEdge';
import { Words } from './Words';
import { SectionIndex } from './SectionIndex';
import './ContactTerminal.css';

type Drafts = Record<Intent['id'], { subject: string; body: string }>;
const initial = (): Drafts =>
  Object.fromEntries(intents.map((i) => [i.id, { subject: i.subject, body: i.body }])) as Drafts;

const CMD = 'connect --intent ';

/** `> connect --intent …` types itself once, on arrival; after that a new choice retypes only the argument. */
function Command({ arg }: { arg: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const seen = useSeenOnce(ref, 0.5);
  const still = useReducedMotion() || useMotionPaused();
  const full = CMD + arg;
  const [n, setN] = useState(0);
  const shown = useRef(0);
  useEffect(() => {
    if (!seen) return;
    if (still) {
      setN(full.length);
      shown.current = full.length;
      return;
    }
    let k = Math.min(shown.current, CMD.length);
    setN(k);
    const off = motion.register(
      () => {
        k += 1;
        shown.current = k;
        setN(k);
        if (k >= full.length) off();
      },
      { hz: 60, fixed: true, label: 'cmd-type' },
    );
    return off;
  }, [full, seen, still]);
  return (
    <p className="con__cmd mono" ref={ref} aria-hidden="true">
      <span className="con__p">&gt;</span> {full.slice(0, Math.min(n, CMD.length))}
      <span className="con__arg">{full.slice(CMD.length, n)}</span>
      {/* moved by a transform, one mono advance per character: nothing on the line is ever laid out twice */}
      <span className="con__cur" style={{ transform: `translateX(calc(${n + 2} * var(--adv)))` }} />
    </p>
  );
}

export function ContactTerminal() {
  const [intent, setIntent] = useState<Intent['id']>('internship-2027');
  const [drafts, setDrafts] = useState<Drafts>(initial);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState('');
  const clear = useRef<() => void>(() => {});
  useEffect(() => () => clear.current(), []);

  const d = drafts[intent];
  const copy = async (label: string, text: string) => {
    setStatus((await copyText(text)) ? `${label} copied` : 'Copy failed. Select the text and copy it by hand.');
    clear.current();
    clear.current = motion.after(2400, () => setStatus(''));
  };
  const edit = (patch: Partial<{ subject: string; body: string }>) => setDrafts((s) => ({ ...s, [intent]: { ...s[intent], ...patch } }));
  const reset = () => {
    const t = intents.find((i) => i.id === intent)!;
    edit({ subject: t.subject, body: t.body });
  };

  return (
    <section className="con tone-instrument" id="contact" data-tone="instrument" aria-labelledby="con-h">
      <HalftoneEdge side="top" seed={13} />
      <div className="wrap con__wrap">
        <SectionIndex n="06" name="Contact" />
        <div className="con__head">
          <h2 className="con__h" id="con-h">
            <Words lines={['Have a problem worth looking closer at?']} />
          </h2>
          <p className="con__lead">
            Open to <strong>2027 internships</strong>, research collaborations, and engineering work involving computer vision, generative models, and system design.
          </p>
        </div>

        <div className="con__line">
          <Command arg={intent} />
          <fieldset className="con__ints">
            <legend className="sr-only">What it is about</legend>
            {intents.map((i) => (
              <label key={i.id} className="con__int mono">
                <input className="sr-only" type="radio" name="intent" checked={intent === i.id} onChange={() => setIntent(i.id)} />
                {i.id}
              </label>
            ))}
          </fieldset>
        </div>

        <a className="con__go" href={mailto(d.subject, d.body)}>
          <span className="con__go-t">Write to me</span>
          <span className="con__go-s">
            <span className="sr-only">Opens your mail app. </span>
            {d.subject}
          </span>
          <svg className="con__go-a" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path d="M8 40 38 10M14 9h25v25" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="miter" />
          </svg>
        </a>

        <div className="con__quiet">
          <p className="con__mail">
            <span className="con__addr">{profile.email}</span>
            <button type="button" className="con__q con__copy" onClick={() => copy('Email', profile.email)}>
              {status === 'Email copied' ? 'Copied' : 'Copy'}
              <span className="sr-only"> email address</span>
            </button>
          </p>
          <ul className="con__links" role="list">
            <li><a className="con__q" href={profile.github} target="_blank" rel="noopener noreferrer">GitHub ↗</a></li>
            {profile.scholar && <li><a className="con__q" href={profile.scholar} target="_blank" rel="noopener noreferrer">Google Scholar ↗</a></li>}
            {profile.linkedin && <li><a className="con__q" href={profile.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn ↗</a></li>}
            {profile.cv && <li><a className="con__q" href={profile.cv} download={profile.cvFile}>CV ↓</a></li>}
          </ul>
          <button type="button" className="con__q con__more" aria-expanded={editing} aria-controls="con-edit" onClick={() => setEditing((e) => !e)}>
            Edit the message first <span className="con__pm" aria-hidden="true">{editing ? '−' : '+'}</span>
          </button>
          <p className={`con__status${status.startsWith('Copy failed') ? '' : ' sr-only'}`} role="status" aria-live="polite">{status}</p>
        </div>

        <div className="con__edit" id="con-edit" hidden={!editing}>
          <label htmlFor="c-sub">Subject</label>
          <input id="c-sub" className="con__in mono" value={d.subject} onChange={(e) => edit({ subject: e.target.value })} spellCheck={false} />
          <label htmlFor="c-body">Message <span className="dim">[brackets] are yours to fill</span></label>
          <textarea id="c-body" className="con__in mono" rows={13} value={d.body} onChange={(e) => edit({ body: e.target.value })} />
          <p className="con__acts">
            <button type="button" className="con__q" onClick={() => copy('Message', `Subject: ${d.subject}\n\n${d.body}`)}>{status === 'Message copied' ? 'Message copied' : 'Copy message'}</button>
            <button type="button" className="con__q" onClick={reset}>Reset</button>
          </p>
        </div>
      </div>

      <footer className="fin">
        <FindTheDot />
        <div className="fin__row wrap">
          <span>© {new Date().getFullYear()} {profile.name}</span>
          <span>{profile.location.split(',')[0]}, {profile.country}</span>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>
    </section>
  );
}
