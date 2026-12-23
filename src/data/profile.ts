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
  // public/Ayush_Chaudhary_CV.pdf is resumes/resume_ml_research.pdf without the phone number
  cv: `${import.meta.env.BASE_URL}Ayush_Chaudhary_CV.pdf` as string | undefined,
  cvFile: 'Ayush_Chaudhary_CV.pdf',

  heroLead: 'Third-year undergraduate. First author on five papers.',
  heroSupport:
    'One of my models beats 14 others at finding the first visible sign of diabetic retinopathy. Another ranks first at all six hospitals it had never seen. I also build flood simulators, open worlds and cars you drive from a browser.',
  announcement: {
    venue: 'ICMC 2027 · IIT Guwahati',
    title: 'Oral, and recommended for Best Paper',
    highlight: 'Best Paper',
    href: '#research',
  },

  telemetry: [
    { k: '01', text: 'Two papers accepted, one oral', live: false },
    { k: '02', text: 'Open to 2027 internships', live: true },
    { k: '03', text: 'Ex-intern @ Rockwell Automation', live: false },
    { k: '04', text: 'Hackathons: 1st, 2nd, 3rd, 4th', live: false },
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
