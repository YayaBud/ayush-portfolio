import { describe, expect, it } from 'vitest';
import { games } from '../data/games';
import { Cells, GLYPHS, INK, glyph } from './cells';
import { Camera, type Input } from './game';
import { SPECS } from './specs';

const IDLE: Input = { x: 0, y: 0, hand: false, fire: false, held: false };
const SIZES = [[180, 50, 1.66], [64, 32, 1.6], [97, 75, 1.75]] as const;

describe('the games', () => {
  it('has one engine per fact, in the same order', () => {
    expect(SPECS.map((s) => s.id)).toEqual(games.map((g) => g.id));
    // the characters get smaller as the years go on
    for (let i = 1; i < SPECS.length; i++) expect(SPECS[i].ch).toBeLessThan(SPECS[i - 1].ch);
  });

  for (const s of SPECS)
    it(`${s.id} plays itself for 40 s on any grid, the same way every time`, () => {
      for (const [cols, rows, asp] of SIZES) {
        const run = () => {
          const g = new s.make(cols, rows, asp, 7);
          const c = new Cells(cols, rows, asp, 2);
          for (let i = 0; i < 40 * 60; i++) {
            g.step(1 / 60, IDLE);
            g.shocks.length = 0;
            if (i % 120 === 0) {
              c.clear();
              g.draw(c);
              expect(g.hero.x).toBeGreaterThan(-cols * 0.2);
              expect(g.hero.x).toBeLessThan(cols * 1.2);
              expect(g.hero.y).toBeGreaterThan(-rows * 0.3);
              expect(g.hero.y).toBeLessThan(rows * 1.3);
              if (g.view) expect([...g.view.p, ...g.view.cam.pos].every(Number.isFinite)).toBe(true);
            }
          }
          // nobody played, so nobody won
          expect(g.won).toBe(false);
          return c.data.join();
        };
        const a = run();
        expect(a.includes(`${glyph('@')},${INK.lime}`)).toBe(true);
        if (cols === 64) expect(run()).toBe(a);
      }
    });
});

describe('the screen', () => {
  it('knows every character once', () => {
    expect(new Set(GLYPHS).size).toBe([...GLYPHS].length);
    expect([...GLYPHS].length).toBeLessThanOrEqual(256);
  });
  it('ignores what falls outside', () => {
    const c = new Cells(4, 3, 1.6, 2);
    c.say(-3, 2, 'HELLO', INK.pale);
    c.line(-9, -9, 20, 20, INK.pale);
    expect(c.data.length).toBe(48);
  });
  it('finds the ground under a cell where the camera shows it', () => {
    const cam = new Camera();
    cam.pos = [2, 6, -3];
    cam.look(0.6, -0.5);
    cam.foc = 2;
    const p = cam.to([4, 0, 5], 120, 50, 1.66);
    const g = cam.ground(p.x, p.y, 120, 50, 1.66)!;
    expect(g.x).toBeCloseTo(4, 5);
    expect(g.z).toBeCloseTo(5, 5);
  });
});
