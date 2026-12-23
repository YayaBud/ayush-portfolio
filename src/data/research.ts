// Research record. Every figure here is copied from the project's own records
// (INSPECT paper repo, NetrAD results, ICMC acceptance, LookTwice paper). Nothing is rounded up or inferred.
// No DOI is out yet, so none is invented: BibTeX uses `note` instead. Titles, venues and status match the CV
// in public/, which names the two journals (user, 2026-12-23).

import { profile } from './profile';

export type PaperStatus = 'accepted' | 'review' | 'prep';

export interface Paper {
  id: 'P-01' | 'P-02' | 'P-03' | 'P-04' | 'P-05';
  status: PaperStatus;
  venue: string;
  /** one honest line on what the status does and does not mean */
  statusNote: string;
  title: string;
  authors: readonly string[];
  /** index name: a faithful shortening of the title */
  short: string;
  /** the status in one or two words, and where */
  state: string;
  at?: string;
  /** the one thing to remember: `n` + `of` + `text` when a figure is public, `text` alone when none is */
  finding: { n?: string; of?: string; text: string };
  /** two short sentences at most */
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
    venue: 'ICMC 2027, IIT Guwahati · Springer',
    statusNote:
      'Accepted for oral presentation, 11–13 January 2027, and for the Springer proceedings. A reviewer recommended it for the Best Paper Award.',
    title:
      'Which Lesion Painter, at Which Resolution? Procedural Noise and Blending for Learning Retinal Lesion Segmentation from Healthy Images',
    authors: ['A. Chaudhary', 'D. Sharma'],
    short: 'Painted lesions',
    state: 'Accepted, oral',
    at: 'ICMC 2027',
    finding: { n: '4×', text: 'the precision of the same network trained on 81 expert-labelled images' },
    summary:
      'Paint lesions onto healthy retinas, train on those, and no doctor has to label anything. A reviewer recommended it for Best Paper.',
    details: {
      problem: 'Expert lesion masks are slow and expensive, and published lesion painters change several design choices at once.',
      mechanism:
        'Noise field, blending and resolution are varied one at a time over 80 controlled runs, with a proof of exactly what Poisson blending changes.',
      signal:
        'On microaneurysms at 512 px, the best painter reaches 4 times the average precision of the same network trained on 81 expert-labelled images.',
    },
    links: { pdfRequest: pdfRequest('Which Lesion Painter, at Which Resolution?') },
    bibtex: `@inproceedings{chaudhary_lesion_painter,
  title  = {Which Lesion Painter, at Which Resolution? Procedural Noise and Blending for Learning Retinal Lesion Segmentation from Healthy Images},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  booktitle = {13th International Conference on Mathematics and Computing (ICMC 2027)},
  year   = {2027},
  note   = {Accepted, oral. Springer proceedings to appear}
}`,
  },
  {
    id: 'P-02',
    status: 'review',
    venue: 'Submitted to Expert Systems with Applications',
    statusNote: 'Under submission, not accepted yet.',
    title:
      'NetrAD: Label-Free Microaneurysm Detection in Fundus Images via Tiled Diffusion Reconstruction and Lesion-Size-Aware Evaluation',
    authors: ['A. Chaudhary', 'D. Sharma'],
    short: 'NetrAD',
    state: 'Submitted',
    at: 'Expert Systems with Applications',
    finding: { n: '14', of: 'of 14', text: 'unsupervised methods beaten on microaneurysms, on all three datasets' },
    summary:
      'Trained only on healthy eyes, it finds 28.9% of lesions under 20 pixels on a dataset it never saw. The best rival finds 3.0%.',
    details: {
      problem:
        'Microaneurysms are the first visible sign of diabetic retinopathy, often a few pixels wide. They are 5.1% of lesion pixels, so pooled scores hide who can find them.',
      mechanism:
        'Pixel-space diffusion trained on 32,937 healthy fundus images, picked from 55,917 across ten public sources by a 15-criterion quality gate. What it cannot redraw is the lesion.',
      signal:
        'On microaneurysms it scores 2.4–7.5× the random floor while every one of the 14 rivals stays below 1.5×. The 28.9% against 3.0% is on e-ophtha, at equal false positives.',
    },
    links: { pdfRequest: pdfRequest('NetrAD') },
    bibtex: `@unpublished{chaudhary_netrad,
  title  = {{NetrAD}: Label-Free Microaneurysm Detection in Fundus Images via Tiled Diffusion Reconstruction and Lesion-Size-Aware Evaluation},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  note   = {Manuscript submitted}
}`,
  },
  {
    id: 'P-03',
    status: 'prep',
    venue: 'In preparation',
    statusNote: 'Results are final on the numbers shown; the paper is not submitted yet.',
    title: 'LookTwice: Small-Polyp Segmentation in Unseen Hospitals',
    authors: ['A. Chaudhary', 'C. Dhiman', 'D. Sharma'],
    short: 'LookTwice',
    state: 'In preparation',
    finding: { n: '6', of: 'of 6', text: 'unseen hospitals where it ranks first, ahead of seven published models' },
    summary:
      'Segment the frame, zoom in on the answer, segment again. Small polyps are the ones endoscopists miss, and it wins there by 4.7–12.2 Dice points.',
    details: {
      problem:
        'The standard benchmark leaks: one “unseen” test set is an exact subset of another, and 46 of the 62 images in a third closely match training frames.',
      mechanism: 'The same network runs twice, the second time on a zoomed crop of its own first mask.',
      signal:
        'On small polyps from six hospitals no model had seen, it beats all seven released models by 4.7 to 12.2 Dice points, and it has the best mean Dice at every one of the six.',
    },
    links: { pdfRequest: pdfRequest('LookTwice') },
    bibtex: `@unpublished{chaudhary_looktwice,
  title  = {{LookTwice}: Small-Polyp Segmentation in Unseen Hospitals},
  author = {Chaudhary, Ayush and Dhiman, Chhavi and Sharma, Dhruv},
  note   = {In preparation}
}`,
  },
  {
    id: 'P-04',
    status: 'accepted',
    venue: 'INSPECT 2026, IIT Patna · IEEE',
    statusNote: 'Accepted and presented. The IEEE Xplore listing is still pending, so no DOI or page range is given.',
    title:
      'Rethinking GQA Evaluation: How Answer Normalisation and Type Weighting Alter Small Vision-Language Model Rankings',
    authors: ['A. Chaudhary', 'D. Sharma'],
    short: 'GQA evaluation',
    state: 'Accepted',
    at: 'INSPECT 2026',
    finding: { n: '5', of: 'of 7', text: 'AI models change rank when only the scoring rule changes' },
    summary: 'Same models, same answers, a different leaderboard. One scoring choice moves a model by up to 12.5 points.',
    details: {
      problem:
        'Small vision-language model leaderboards move with how answers are string-matched and how question types are weighted.',
      mechanism:
        'Re-score open models on 5,000 GQA questions under different normalisation and weighting rules, then test each rank change with paired statistics.',
      signal: 'Answer normalisation alone shifts scores by 0.38–12.54 points and reorders 5 of 7 systems.',
    },
    links: { pdfRequest: pdfRequest('Rethinking GQA Evaluation') },
    bibtex: `@inproceedings{chaudhary_gqa_normalisation,
  title  = {Rethinking {GQA} Evaluation: How Answer Normalisation and Type Weighting Alter Small Vision-Language Model Rankings},
  author = {Chaudhary, Ayush and Sharma, Dhruv},
  booktitle = {INSPECT 2026},
  note   = {Accepted. IEEE Xplore listing pending; no DOI assigned yet}
}`,
  },
  {
    id: 'P-05',
    status: 'review',
    venue: 'Submitted to the International Journal of Computer Vision',
    statusNote: 'Under submission, not accepted yet.',
    title:
      'Selection–Generation Decomposition for Inference-Time Information Fusion in Small Vision-Language Models',
    authors: ['A. Chaudhary', 'D. Sharma'],
    short: 'Selection–generation',
    state: 'Submitted',
    at: 'Int. Journal of Computer Vision',
    finding: { n: '14×', text: 'faster than a multi-step pipeline, and more accurate' },
    summary: 'Three small models that vote beat one that deliberates: 70.5% against 68.2%, with no larger model anywhere.',
    details: {
      problem: 'Making small vision-language models more accurate at answer time without calling a larger one.',
      mechanism: 'Split the job in two, choosing which candidate evidence to trust and writing the answer from it, then study each half.',
      signal:
        'Voting across three 2B models scores 70.5% against 68.2% for a multi-step pipeline built on one of them, in 0.66 s instead of 9.53 s. Reweighted accuracy, 4,830 GQA questions; memory use was not matched.',
    },
    links: { pdfRequest: pdfRequest('Selection-Generation Decomposition') },
    bibtex: `@unpublished{chaudhary_selection_generation,
  title  = {Selection--Generation Decomposition for Inference-Time Information Fusion in Small Vision-Language Models},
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
