import { useCallback, useEffect, useState } from 'react';
import { Ground } from './components/Ground';
import { playScore } from './motion/Score';
import { useReducedMotion } from './hooks/useReducedMotion';
import { Navigation } from './components/Navigation';
import { IntroSequence } from './components/IntroSequence';
import { EditorialHero } from './components/EditorialHero';
import { ResearchInstrument } from './components/ResearchInstrument';
import { ResearchRegister } from './components/ResearchRegister';
import { ProjectCatalogue } from './components/ProjectCatalogue';
import { GameReel } from './components/GameReel';
import { ProofLedger } from './components/ProofLedger';
import { ContactTerminal } from './components/ContactTerminal';

export default function App() {
  const [introDone, setIntroDone] = useState(false);
  const done = useCallback(() => setIntroDone(true), []);
  const reduced = useReducedMotion();
  // the score needs the ground: without it (no WebGL, reduced motion) the page is the still version
  useEffect(() => (reduced || document.documentElement.dataset.ground !== 'on' ? undefined : playScore()), [reduced]);
  return (
    <>
      <Ground />
      <IntroSequence onDone={done} />
      <Navigation />
      <main id="main">
        {/* one act: the hero and the scan share one pinned screen; the way from one to the other is through the pupil */}
        <div className="act">
          <EditorialHero introDone={introDone} />
          <ResearchInstrument />
          <div className="act__lead" />
          <div className="act__spacer" />
          <span className="act__anchor" id="benchmarks" />
        </div>
        <ResearchRegister />
        <ProjectCatalogue />
        <GameReel />
        <ProofLedger />
        <ContactTerminal />
      </main>
    </>
  );
}
