import { profile } from './profile';

export interface Intent {
  id: 'internship-2027' | 'research' | 'collab';
  subject: string;
  body: string;
}

// Messages are written from the visitor to Ayush. Square brackets mark what the visitor fills in.
export const intents: readonly Intent[] = [
  {
    id: 'internship-2027',
    subject: 'Internship 2027: computer vision / generative models',
    body: `Hi Ayush,

I'm writing from [team / company] about a 2027 internship. Your pixel-space diffusion work on fundus anomaly detection and your small-VLM evaluation paper are close to what we work on: [what the team works on].

The role would involve [scope], starting [month], [remote / on-site, city].

Could we find twenty minutes this month to talk it through?

Thanks,
[your name]`,
  },
  {
    id: 'research',
    subject: 'Research collaboration: pixel-space diffusion / evaluation',
    body: `Hi Ayush,

I came across your work on pixel-space diffusion and wanted to discuss a research collaboration involving [problem / dataset].

What I have: [data, compute or domain access]. What I'm after: [the question you want answered, in one sentence].

Happy to send a short note first if that's easier.

Thanks,
[your name]`,
  },
  {
    id: 'collab',
    subject: 'Engineering collaboration: simulation / vision / tooling',
    body: `Hi Ayush,

I'm working on [project] and need help with [simulation / vision pipeline / evaluation tooling]. Your flood simulator and browser-driven RC car suggest you've built similar pieces.

Scope: [what needs building]. Timeline: [dates]. Stack: [languages / hardware].

If that sounds interesting I'll send details.

Thanks,
[your name]`,
  },
];

export const mailto = (subject: string, body: string) =>
  `mailto:${profile.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
