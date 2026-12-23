// Research record. Every figure here is copied from the project's own records
// (INSPECT paper repo, NetrAD results). Nothing is rounded up; nothing is inferred.
// Two papers carry no DOI/year/venue page yet, so none is invented: BibTeX uses `note` instead.
// Both are with journals; the journals are not named while the papers are being judged.

import { profile } from './profile';

export type PaperStatus = 'accepted' | 'review' | 'prep';

export interface Paper {
  id: 'P-01' | 'P-02' | 'P-03';
  status: PaperStatus;
  statusLabel: string;
  venue: string;
  /** one honest line on what the status does and does not mean */
  statusNote: string;
  title: string;
  authors: readonly string[];
  contribution: string;
  /** index name: a faithful shortening of the title */
  short: string;
  /** the status in one or two words, and where (only once a venue holds the paper) */
  state: string;
  at?: string;
  /** the one thing to remember: `n` + `of` + `text` when a figure is public, `text` alone when none is */
  finding: { n?: string; of?: string; text: string };
  /** `contribution`, cut to one short sentence */
  summary: string;
  details: { problem: string; mechanism: string; signal: string };
  links: { code?: { href: string; label: string }; pdfRequest: string };
  bibtex: string;
}

const pdfRequest = (title: string) =>
  `mailto:${profile.email}?subject=${encodeURIComponent('PDF request: ' + title)}`;

export const papers: readonly Paper[] = [
  {
    id: 'P-01',
    status: 'accepted',
    statusLabel: '✓ ACCEPTED · INSPECT 2026',
    venue: 'INSPECT 2026 · IEEE',
    statusNote: 'Accepted and presented online. The IEEE Xplore listing is still pending, so no DOI or page range is given.',
    title:
      'Rethinking GQA Evaluation: How Answer Normalisation and Type Weighting Alter Small Vision-Language Model Rankings',
    authors: ['A. Chaudhary', 'D. Sharma'],
    contribution:
      'The same answers, scored two defensible ways, give two different leaderboards. The paper measures how much of a small-VLM ranking is the model and how much is the scoring rule.',
    short: 'GQA evaluation',
    state: 'Accepted',
    at: 'INSPECT 2026',
    finding: { n: '5', of: 'of 7', text: 'systems change rank under answer normalisation alone' },
    summary: 'Measures how much of a small-VLM ranking is the model and how much is the scoring rule.',
    details: {
      problem:
        'Small vision-language model leaderboards move with how answers are string-matched and how question types are weighted.',
      mechanism:
        'Re-score open models on 5,000 GQA questions under different normalisation and weighting rules, then test each rank change with paired statistics.',
      signal:
        'Answer normalisation alone shifts scores by 0.38–12.54 points and reorders 5 of 7 systems.',
    },
    links: {
      pdfRequest: pdfRequest('Rethinking GQA Evaluation'),
    },
    bibtex: `@inproceedings{chaudhary_gqa_normalisation,
  title  = {Rethinking {GQA} Evaluation: How Answer Normalisation and Type Weighting Alter Small Vision-Language Model Rankings},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  booktitle = {INSPECT 2026},
  note   = {Accepted. IEEE Xplore listing pending; no DOI assigned yet}
}`,
  },
  {
    id: 'P-02',
    status: 'review',
    statusLabel: '▒ SUBMITTED',
    venue: 'Submitted to a journal',
    statusNote: 'Not accepted yet. Headline numbers and code are released with the paper.',
    title:
      'Selection–Generation Decomposition for Inference-Time Information Fusion in Small Vision-Language Models',
    authors: ['A. Chaudhary', 'D. Sharma'],
    contribution:
      'Splits inference into two jobs, choosing which candidate evidence to trust and writing the answer from it, so a small model fuses information without a larger one.',
    short: 'Selection–generation',
    state: 'Submitted',
    finding: { text: 'Results are withheld until the paper is public.' },
    summary: 'Chooses which candidate evidence to trust, then writes the answer from it, without a larger model.',
    details: {
      problem: 'Fusing information at inference time in small vision-language models.',
      mechanism:
        'Decompose the job into a selection branch and a generation branch, then fuse the two.',
      signal: 'Quantitative results are withheld until the paper is public.',
    },
    links: { pdfRequest: pdfRequest('Selection-Generation Decomposition') },
    bibtex: `@unpublished{chaudhary_selection_generation,
  title  = {Selection--Generation Decomposition for Inference-Time Information Fusion in Small Vision-Language Models},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  note   = {Manuscript submitted}
}`,
  },
  {
    id: 'P-03',
    status: 'review',
    statusLabel: '▒ SUBMITTED',
    venue: 'Submitted to a journal',
    statusNote: 'Not accepted yet.',
    title:
      'NetrAD: Pixel-Space Diffusion for Microaneurysm-Scale Anomaly Detection, and Why Aggregate Scores Miss It',
    authors: ['A. Chaudhary', 'D. Sharma'],
    contribution:
      'A diffusion model trained only on healthy fundus images. It never sees a lesion label; whatever it cannot redraw is the lesion. The paper also shows why pooled metrics hide that it works.',
    short: 'NetrAD',
    state: 'Submitted',
    finding: { n: '14', of: 'of 14', text: 'unsupervised baselines beaten on microaneurysms' },
    summary: 'Trained only on healthy fundus images. What it cannot redraw is the lesion.',
    details: {
      problem:
        'Pooled pixel scores are dominated by haemorrhages (53% of lesion pixels); microaneurysms are 5.1%.',
      mechanism:
        'Pixel-space diffusion trained only on 32,937 healthy fundus images, picked from 55,917 across ten public sources by a 15-criterion quality gate. The lesion signal is the reconstruction residual.',
      signal:
        'Leads all 14 unsupervised baselines on microaneurysms: 2.4–7.5× the random floor while every competitor stays below 1.5×.',
    },
    links: { pdfRequest: pdfRequest('NetrAD') },
    bibtex: `@unpublished{chaudhary_netrad,
  title  = {{NetrAD}: Pixel-Space Diffusion for Microaneurysm-Scale Anomaly Detection, and Why Aggregate Scores Miss It},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  note   = {Manuscript submitted}
}`,
  },
] as const;

/** Reported NetrAD result (from the paper's own tables). Kept apart from every synthetic demo. */
export const netradReported = {
  baselines: 14,
  datasets: 'DDR · IDRiD · e-ophtha',
  floorMultiple: { netradLo: 2.4, netradHi: 7.5, rivalCeiling: 1.5 },
  /** lesions under 20 px found at an equal false-positive budget, DDR */
  small: { netrad: 41.5, bestRival: 8.4 },
  /** region-level score vs pooled score */
  aupro: { netrad: 0.676, bestRival: 0.535 },
  pooledAurocRank: 5,
  trainHealthy: 32937,
  candidates: 55917,
} as const;
