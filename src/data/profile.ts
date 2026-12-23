// Single source of truth for personal facts. Edit here; components never hard-code them.
// Anything undefined is simply not rendered (no placeholder links).

export const profile = {
  name: 'Ayush Chaudhary',
  handle: 'ayush-chaudhary',
  location: 'Noida, IN',
  country: 'India',
  timeZone: 'Asia/Kolkata',
  email: 'chaudharyayush4121@gmail.com',
  github: 'https://github.com/YayaBud',
  linkedin: undefined as string | undefined, // not supplied: no button is rendered
  scholar: undefined as string | undefined, // not supplied: no button is rendered
  // To show the CV: put a version cleared for the public in public/ and set this to `${import.meta.env.BASE_URL}Ayush_Chaudhary_CV.pdf`.
  cv: undefined as string | undefined,
  cvFile: 'Ayush_Chaudhary_CV.pdf',

  heroLead: 'Third-year computer science student at Amity University, Noida.',
  heroSupport:
    'I train pixel-space diffusion and small vision-language models on a shared A100, and build the simulators, games and hardware around them.',
  announcement: {
    venue: 'Research · INSPECT 2026',
    title: 'How evaluation changes small VLM rankings',
    highlight: 'evaluation changes',
    href: '#research',
  },

  telemetry: [
    { k: '01', text: 'Three first-author papers', live: false },
    { k: '02', text: 'Open to 2027 internships', live: true },
    { k: '03', text: 'Ex-intern @ Rockwell Automation', live: false },
    { k: '04', text: 'Research w/ Dr. Dhruv Sharma', live: false },
  ],

  /** `n` is the section's own number on the page */
  nav: [
    { n: '02', label: 'Research', href: '#research' },
    { n: '03', label: 'Builds', href: '#builds' },
    { n: '04', label: 'Games', href: '#games' },
    { n: '05', label: 'Record', href: '#record' },
    { n: '06', label: 'Contact', href: '#contact' },
  ],
} as const;

export type Profile = typeof profile;
