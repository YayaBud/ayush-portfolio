// Dual-path inference trace for P-02. Illustrative states of a selection–generation pipeline.
// The confidences below are NOT outputs of the paper's model; they are a worked example whose
// arithmetic is real, so each step's numbers follow from the previous one.

export interface Candidate {
  id: 'A' | 'B';
  text: string;
  /** the generator's own confidence in this candidate */
  conf: number;
  /** how well the answer agrees with the visual evidence cue (0..1) */
  grounding: number;
}

export const QUESTION = {
  image: 'Photo: a shelf holding two cups and a jar',
  text: 'How many cups are on the shelf?',
};

export const CANDIDATES: readonly Candidate[] = [
  { id: 'A', text: 'two', conf: 0.61, grounding: 0.78 },
  { id: 'B', text: 'three', conf: 0.54, grounding: 0.35 },
];

export interface TraceStep {
  n: number;
  title: string;
  note: string;
  line: string;
  /** which diagram nodes glow */
  active: ('input' | 'A' | 'B' | 'select' | 'generate' | 'out')[];
  showCand: boolean;
  disagree: boolean | null;
  scores: { A: number | null; B: number | null };
  selected: 'A' | 'B' | null;
  fusedConf: number | null;
  output: string | null;
}

const sel = (c: Candidate) => c.conf * c.grounding;

export function buildTrace(): TraceStep[] {
  const [a, b] = CANDIDATES;
  const sa = sel(a);
  const sb = sel(b);
  const winner = sa >= sb ? a : b;
  const loser = winner === a ? b : a;
  const fused = Math.max(sa, sb) / (sa + sb);
  const f = (x: number) => x.toFixed(2);
  return [
    {
      n: 0,
      title: 'Input',
      note: 'One image, one question. Nothing has been generated yet.',
      line: `input   "${QUESTION.text}"`,
      active: ['input'],
      showCand: false,
      disagree: null,
      scores: { A: null, B: null },
      selected: null,
      fusedConf: null,
      output: null,
    },
    {
      n: 1,
      title: 'Candidate generation',
      note: 'Two independent readings of the image are produced, each with its own confidence.',
      line: `gen     A="${a.text}" conf ${f(a.conf)} · B="${b.text}" conf ${f(b.conf)}`,
      active: ['A', 'B'],
      showCand: true,
      disagree: null,
      scores: { A: null, B: null },
      selected: null,
      fusedConf: null,
      output: null,
    },
    {
      n: 2,
      title: 'Disagreement',
      note: 'The candidates differ, so confidence alone would be a coin-flip between two plausible answers. Selection has to decide.',
      line: `check   "${a.text}" ≠ "${b.text}" → disagree`,
      active: ['A', 'B', 'select'],
      showCand: true,
      disagree: a.text !== b.text,
      scores: { A: null, B: null },
      selected: null,
      fusedConf: null,
      output: null,
    },
    {
      n: 3,
      title: 'Selection',
      note: 'Selection scores each candidate by confidence × grounding in the image, not by confidence alone.',
      line: `select  A ${f(a.conf)}×${f(a.grounding)}=${f(sa)} · B ${f(b.conf)}×${f(b.grounding)}=${f(sb)}`,
      active: ['select'],
      showCand: true,
      disagree: true,
      scores: { A: sa, B: sb },
      selected: null,
      fusedConf: null,
      output: null,
    },
    {
      n: 4,
      title: 'Confidence comparison',
      note: `${winner.id} wins on evidence even though its own confidence was only ${f(winner.conf - loser.conf)} higher. The margin is what generation inherits.`,
      line: `compare ${winner.id} leads by ${f(Math.abs(sa - sb))} → select ${winner.id}`,
      active: ['select'],
      showCand: true,
      disagree: true,
      scores: { A: sa, B: sb },
      selected: winner.id,
      fusedConf: null,
      output: null,
    },
    {
      n: 5,
      title: 'Final generation',
      note: `The answer is written from ${winner.id}'s evidence, with ${loser.id} kept as the contrast case.`,
      line: `gen     condition on ${winner.id}, contrast ${loser.id}`,
      active: ['generate'],
      showCand: true,
      disagree: true,
      scores: { A: sa, B: sb },
      selected: winner.id,
      fusedConf: null,
      output: null,
    },
    {
      n: 6,
      title: 'Fused output',
      note: `Fused confidence is the winner's share of total evidence: ${f(Math.max(sa, sb))} / ${f(sa + sb)}.`,
      line: `output  "${winner.text}" · fused conf ${f(fused)}`,
      active: ['out'],
      showCand: true,
      disagree: true,
      scores: { A: sa, B: sb },
      selected: winner.id,
      fusedConf: fused,
      output: winner.text,
    },
  ];
}

export const TRACE = buildTrace();
