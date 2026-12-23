// The games, oldest first. Dates are from the repositories' and the files' own history (checked 2026-12-23);
// descriptions restate each project's README or notes. `repo: null` = nothing public to link to, `where` says why.

export interface GameFact {
  id: string;
  name: string;
  when: string;
  made: string;
  /** what this one had that the ones before it did not */
  adds: string;
  line: string;
  repo: string | null;
  where?: string;
  /** how the text version on this page is played */
  hint: string;
}

export const games: readonly GameFact[] = [
  {
    id: 'pong', name: 'Pong', when: '2022', made: 'Python, Pygame', adds: 'a ball',
    line: 'Where it starts: Pong, 2048 and tic-tac-toe in one small launcher.',
    repo: 'https://github.com/YayaBud/MiniGames', hint: 'Move the right paddle',
  },
  {
    id: 'smash', name: 'Rectangle Smash', when: '2025', made: 'C++, SFML', adds: 'waves and two bosses',
    line: 'An arena shooter against geometry. Every fifth wave is a boss fight.',
    repo: 'https://github.com/YayaBud/Rectangle_Smash', hint: 'Move to fly, click for the bomb',
  },
  {
    id: 'gladiator', name: 'Gladiator Arena', when: '2025', made: 'C++, SFML', adds: 'a second player',
    line: 'A two-player duel, built by a team of three. Placed 3rd at Innovortex 3.0.',
    repo: 'https://github.com/YayaBud/GladiatorArena', hint: 'Move to walk, click to strike',
  },
  {
    id: 'emberglass', name: 'Emberglass', when: 'Sep 2026', made: 'Godot, C#', adds: 'an open world',
    line: 'Six regions round a walled city, almost all of it built by scripts.',
    repo: 'https://github.com/YayaBud/emberglass', hint: 'Move to walk, click to pet the cat',
  },
  {
    id: 'cinderfall', name: 'Cinderfall', when: 'Oct 2026', made: 'Three.js', adds: 'a boss that adapts',
    line: 'A duel in ink and watercolour. Stay far and he lunges; back off and he waits.',
    repo: null, where: 'Private repository', hint: 'Move to circle, click to strike',
  },
  {
    id: 'harvest', name: 'Harvest & Haul', when: 'Oct 2026', made: 'Roblox, Luau', adds: 'land that changes',
    line: 'A farm for four players, where every pass of the machine shows on the field.',
    repo: null, where: 'Not on GitHub', hint: 'Move to steer',
  },
  {
    id: 'kashi', name: 'Kashi 2077', when: 'Nov 2026', made: 'Godot', adds: 'first person, at speed',
    line: 'A cyberpunk Varanasi with bunny hops, wall runs and a shotgun that pushes back.',
    repo: null, where: 'Not on GitHub', hint: 'Move to aim, click to fire',
  },
  {
    id: 'toon', name: 'Pixel Toon', when: 'Dec 2026', made: 'Godot, Blender', adds: 'light and weight',
    line: 'The newest: a painterly wood, one heroine and a very heavy hammer.',
    repo: null, where: 'Not on GitHub', hint: 'Move to walk, click to slam',
  },
];
