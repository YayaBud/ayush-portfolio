import { hash2 } from '../lib/rng';
import { INK, type Cells } from './cells';
import { Cinderfall, Emberglass, Harvest, Kashi, Yard } from './deep';
import { Gladiator, Pong, Smash } from './flat';
import { Game } from './game';
import { CINDERFALL, EMBERGLASS, HARVEST, KASHI, YARD } from './scenes';

/** Before the first game and after the last there is only the river, as characters. It falls where the page's own does. */
export class Drip extends Game {
  protected run() {}
  draw(c: Cells) {
    const { cols, rows, asp, t } = this;
    for (let i = 0; i < rows * 5; i++) {
      const u = (hash2(i, 1, 4) + hash2(i, 2, 4) + hash2(i, 3, 4)) / 3 - 0.5;
      const y = (hash2(i, 4, 4) * rows + t * (6 + 5 * hash2(i, 5, 4))) % rows;
      const x = cols / 2 + (u * 11 + Math.sin(y * 0.22 + i) * 0.5) * asp;
      c.ch(x, y, '●oO·.*'[(hash2(i, 6, 4) * 6) | 0], hash2(i, 7, 4) < 0.74 ? INK.lime : INK.dim, 0.55 + 0.45 * hash2(i, 8, 4));
    }
    this.hero = { x: cols / 2, y: rows * 0.4 };
  }
}

export interface Spec {
  id: string;
  /** height of a character, css px at a 1440 px window: it shrinks as the years go on */
  ch: number;
  make: new (cols: number, rows: number, asp: number, seed: number) => Game;
  scene?: string;
}

export const DRIP: Spec = { id: 'drip', ch: 17, make: Drip };
/** same order as data/games.ts */
export const SPECS: readonly Spec[] = [
  { id: 'pong', ch: 26, make: Pong },
  { id: 'smash', ch: 17, make: Smash },
  { id: 'gladiator', ch: 14, make: Gladiator },
  { id: 'emberglass', ch: 11, make: Emberglass, scene: EMBERGLASS },
  { id: 'cinderfall', ch: 10.5, make: Cinderfall, scene: CINDERFALL },
  { id: 'harvest', ch: 10, make: Harvest, scene: HARVEST },
  { id: 'kashi', ch: 9.5, make: Kashi, scene: KASHI },
  { id: 'toon', ch: 9, make: Yard, scene: YARD },
];
