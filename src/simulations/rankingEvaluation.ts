// Illustrative GQA-style leaderboard. Three anonymised models, five question types.
// Scores are COMPUTED from per-type accuracies and the weighting rule: nothing here is a hard-coded rank.
// Illustrative numbers. The reported INSPECT result is in data/research.ts.

export const TYPES = ['query', 'verify', 'choose', 'logical', 'compare'] as const;
export type QType = (typeof TYPES)[number];

/** GQA's natural question mix vs every type counting equally. */
export const WEIGHTS = {
  natural: { query: 0.51, verify: 0.21, choose: 0.13, logical: 0.12, compare: 0.03 },
  equal: { query: 0.2, verify: 0.2, choose: 0.2, logical: 0.2, compare: 0.2 },
} as const;

export interface ModelRow {
  name: 'Model A' | 'Model B' | 'Model C';
  /** exact-match accuracy per type, raw string comparison (%) */
  raw: Record<QType, number>;
  /** accuracy recovered per type once answers are normalised: "the dog" = "dog", "two" = "2" (points) */
  recovered: Record<QType, number>;
  /** why this model moves, in one clause */
  habit: string;
}

export const MODELS: readonly ModelRow[] = [
  {
    name: 'Model A',
    raw: { query: 48, verify: 80, choose: 78, logical: 70, compare: 72 },
    recovered: { query: 9, verify: 1, choose: 1, logical: 1, compare: 1 },
    habit: 'answers open questions in full phrases, so exact match rejects correct answers',
  },
  {
    name: 'Model B',
    raw: { query: 56, verify: 78, choose: 76, logical: 69, compare: 69 },
    recovered: { query: 2, verify: 1, choose: 1, logical: 1, compare: 1 },
    habit: 'terse answers, already close to the gold string format',
  },
  {
    name: 'Model C',
    raw: { query: 52, verify: 79, choose: 77, logical: 69, compare: 66 },
    recovered: { query: 4, verify: 1, choose: 1, logical: 1, compare: 1 },
    habit: 'in between',
  },
];

export type Setting = 'raw' | 'normalised';

export interface Scored {
  name: ModelRow['name'];
  score: number;
  rank: number;
}

export function score(m: ModelRow, setting: Setting): number {
  const w = setting === 'raw' ? WEIGHTS.natural : WEIGHTS.equal;
  let s = 0;
  for (const t of TYPES) s += w[t] * (m.raw[t] + (setting === 'normalised' ? m.recovered[t] : 0));
  return s;
}

export function board(setting: Setting): Scored[] {
  const rows = MODELS.map((m) => ({ name: m.name, score: score(m, setting), rank: 0 }));
  rows.sort((a, b) => b.score - a.score);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

/** rank change going from raw → normalised + type-weighted (positive = moved up) */
export function rankDelta(): Record<ModelRow['name'], number> {
  const a = board('raw');
  const b = board('normalised');
  const out = {} as Record<ModelRow['name'], number>;
  for (const r of b) out[r.name] = a.find((x) => x.name === r.name)!.rank - r.rank;
  return out;
}

/** share of a model's gain attributable to normalisation alone (natural weights) vs type weighting */
export function attribution(m: ModelRow) {
  const normOnly = (() => {
    let s = 0;
    for (const t of TYPES) s += WEIGHTS.natural[t] * (m.raw[t] + m.recovered[t]);
    return s;
  })();
  return {
    raw: score(m, 'raw'),
    normOnly,
    full: score(m, 'normalised'),
  };
}
