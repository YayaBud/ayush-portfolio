// The flat years: Pong, Rectangle Smash, Gladiator Arena. Redrawn from memory of the real ones, not their code.

import { clamp, hash2, lerp, smoothstep, valueNoise } from '../lib/rng';
import { INK, type Cells } from './cells';
import { figure, type Look } from './figure';
import { Bits, Game, type Input } from './game';

const approach = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));

// ── Pong ─────────────────────────────────────────────────────────────────────
export class Pong extends Game {
  private h = Math.max(4, Math.round(this.rows * 0.24));
  private l = this.rows / 2;
  private r = this.rows / 2;
  private b = { x: this.cols * 0.5, y: this.rows * 0.42, vx: 1, vy: 0.55 };
  private trail: [number, number][] = [];
  private score = [0, 0];
  private hits = 0;
  private wait = 0;
  private miss = 0;
  /** the other two games of that launcher play on in the background, one move for every hit of the ball */
  private xo = '.........';
  private xoNew = -1;
  private tiles = [0, 0, 2, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0];
  private merged: number[] = [];
  private glow = 0;
  private readonly x0 = Math.max(2, Math.round(this.cols * 0.06));
  private readonly x1 = this.cols - 1 - this.x0;

  private markXO() {
    const won = (c: string) => [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].some((l) => l.every((i) => this.xo[i] === c));
    if (won('X') || won('O') || !this.xo.includes('.')) this.xo = '.........';
    // O plays first, as in the original
    const turn = [...this.xo].filter((c) => c !== '.').length % 2 ? 'X' : 'O';
    const free = [...this.xo].flatMap((c, i) => (c === '.' ? [i] : []));
    this.xoNew = free[(this.rng() * free.length) | 0];
    this.xo = this.xo.slice(0, this.xoNew) + turn + this.xo.slice(this.xoNew + 1);
  }
  private slide() {
    // towards the first side that moves anything
    for (const at of [(r: number, c: number) => r * 4 + c, (r: number, c: number) => c * 4 + r, (r: number, c: number) => r * 4 + 3 - c, (r: number, c: number) => (3 - c) * 4 + r]) {
      const next = Array<number>(16).fill(0);
      const merged: number[] = [];
      for (let r = 0; r < 4; r++) {
        let k = 0;
        let last = 0;
        for (let c = 0; c < 4; c++) {
          const n = this.tiles[at(r, c)];
          if (!n) continue;
          if (n === last) {
            next[at(r, k - 1)] = n * 2;
            merged.push(at(r, k - 1));
            last = 0;
          } else {
            next[at(r, k++)] = n;
            last = n;
          }
        }
      }
      if (next.every((n, i) => n === this.tiles[i])) continue;
      const free = next.flatMap((n, i) => (n ? [] : [i]));
      next[free[(this.rng() * free.length) | 0]] = this.rng() < 0.9 ? 2 : 4;
      this.tiles = next;
      this.merged = merged;
      return;
    }
    this.tiles = this.tiles.map((_, i) => (i === 5 || i === 10 ? 2 : 0)); // full: a new board
  }
  private move() {
    this.markXO();
    this.slide();
    this.glow = 1;
  }

  protected run(dt: number, input: Input) {
    const { b, rows } = this;
    this.glow = Math.max(0, this.glow - dt * 1.6);
    const v = (this.x1 - this.x0) * (0.52 + Math.min(0.3, this.hits * 0.03));
    // where the ball will meet the right wall, folded back into the court
    const ahead = (x: number) => {
      const span = rows - 3;
      let y = b.y - 1 + (b.vy * v * ((x - b.x) / (b.vx * v))) / this.asp;
      y = Math.abs(((y % (span * 2)) + span * 2) % (span * 2));
      return (y > span ? span * 2 - y : y) + 1;
    };
    const aimR = input.hand ? input.y : b.vx > 0 ? ahead(this.x1) + Math.sin(this.t * 1.7) * this.h * 0.25 : rows / 2;
    const aimL = b.vx < 0 ? ahead(this.x0) + this.miss : rows / 2;
    this.r = clamp(approach(this.r, aimR, input.hand ? 22 : 7, dt), this.h / 2 + 1, rows - 1 - this.h / 2);
    this.l = clamp(approach(this.l, aimL, 5.5, dt), this.h / 2 + 1, rows - 1 - this.h / 2);
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    this.trail.unshift([b.x, b.y]);
    this.trail.length = Math.min(this.trail.length, 26);
    b.x += b.vx * v * dt;
    b.y += (b.vy * v * dt) / this.asp;
    if (b.y < 1.5) (b.y = 3 - b.y), (b.vy = Math.abs(b.vy)), this.shock(b.x, 1, 0.5);
    if (b.y > rows - 1.5) (b.y = 2 * (rows - 1.5) - b.y), (b.vy = -Math.abs(b.vy)), this.shock(b.x, rows - 1, 0.5);
    const meet = (px: number, py: number, dir: number) => {
      if (Math.abs(b.y - py) > this.h / 2 + 0.7) return false;
      b.x = px + dir * 0.6;
      b.vx = dir;
      b.vy = clamp(((b.y - py) / (this.h / 2)) * 0.85 + b.vy * 0.25, -1.05, 1.05);
      this.hits++;
      this.miss = this.rng() < 0.22 ? this.h * 0.95 : (this.rng() - 0.5) * this.h * 0.6;
      this.shock(b.x, b.y, 1.5);
      this.move();
      return true;
    };
    if (b.vx > 0 && b.x > this.x1 - 1 && b.x < this.x1 + 2 && meet(this.x1 - 1, this.r, -1) && input.hand && this.hits > 5) this.won = true;
    if (b.vx < 0 && b.x < this.x0 + 2 && b.x > this.x0 - 1) meet(this.x0 + 2, this.l, 1);
    if (b.x < 0 || b.x > this.cols) {
      const mine = b.x < 0;
      this.score[mine ? 1 : 0]++;
      this.shock(b.x, b.y, 3);
      if (mine && input.hand) this.won = true;
      Object.assign(b, { x: this.cols / 2, y: rows * (0.3 + 0.4 * this.rng()), vx: mine ? -1 : 1, vy: this.rng() - 0.5 });
      this.trail = [];
      this.hits = 0;
      this.wait = 0.5;
    }
  }
  draw(c: Cells) {
    const { rows, cols } = this;
    for (let x = 0; x < cols; x++) {
      c.ch(x, 0, '─', INK.dim, 0.8);
      c.ch(x, rows - 1, '─', INK.dim, 0.8);
    }
    for (let y = 1; y < rows - 1; y++) if (y % 2) c.ch(cols / 2, y, '│', INK.faint);
    const k = rows > 30 ? 2 : 1;
    const w = Math.round(k * this.asp) * 3;
    c.big(cols / 2 - w - 5, 3, String(this.score[0] % 10), k, INK.dim, 0.7);
    c.big(cols / 2 + 6, 3, String(this.score[1] % 10), k, INK.dim, 0.7);
    this.boards(c);
    this.trail.forEach(([x, y], i) => i > 0 && c.ch(x, y, i < 4 ? 'O' : i < 10 ? 'o' : i < 17 ? '·' : '.', INK.lime, 0.75 - i / 40));
    c.fill(this.x0, this.l - this.h / 2, 1, this.h, '█', INK.pale);
    c.fill(this.x1, this.r - this.h / 2, 1, this.h, '█', INK.pale);
    c.ch(this.b.x, this.b.y, '@', INK.lime);
    this.hero = { x: this.b.x, y: this.b.y };
  }
  private boards(c: Cells) {
    const { cols, rows } = this;
    const half = cols / 2 - this.x0 - 2;
    const h = rows > 21 && half > 27 ? 3 : 1; // rows inside a square
    const y0 = Math.round(rows * 0.44);
    const lit = 0.5 + 0.5 * this.glow;
    // tic-tac-toe, left
    const w = h === 3 ? 7 : half < 14 ? 2 : 3;
    let x0 = Math.round(this.x0 + 1 + (half - w * 3 - 2) / 2);
    for (let j = 0; j < h * 3 + 2; j++)
      for (let i = 0; i < w * 3 + 2; i++) {
        const v = i % (w + 1) === w;
        const u = j % (h + 1) === h;
        if (v || u) c.ch(x0 + i, y0 + j, v && u ? '+' : v ? '│' : '─', INK.faint, 0.8);
      }
    [...this.xo].forEach((m, i) => m !== '.' && c.ch(x0 + (i % 3) * (w + 1) + (w >> 1), y0 + Math.floor(i / 3) * (h + 1) + (h >> 1), m, i === this.xoNew ? INK.pale : INK.dim, i === this.xoNew ? lit : 0.7));
    // 2048, right
    const s = h === 3 ? 6 : 3;
    x0 = Math.round(cols / 2 + 1 + (half - s * 4) / 2);
    const g = h === 3 ? 3 : 2;
    this.tiles.forEach((n, i) => {
      const x = x0 + (i % 4) * s;
      const y = y0 - 1 + Math.floor(i / 4) * g;
      if (!n) return c.ch(x + (s >> 1) - 1, y + (g >> 1), '·', INK.faint);
      const fresh = this.merged.includes(i);
      const t = String(n);
      if (h === 3) c.frame(x, y, s - 1, g, fresh ? INK.pale : INK.faint, fresh ? lit : 0.9);
      c.text(x + Math.max(0, Math.floor((s - 1 - t.length) / 2)), y + (h === 3 ? 1 : 1), t, fresh ? INK.pale : INK.dim, fresh ? lit : 0.8);
    });
  }
}

// ── Rectangle Smash ──────────────────────────────────────────────────────────
interface Foe {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  kind: number;
  ph: number;
  hit: number;
}
const FOES = [
  { w: 3.2, h: 2.4, hp: 1, v: 0.2, ink: INK.amber, c: '▒' }, // the zigzagger
  { w: 4.4, h: 3, hp: 2, v: 0.11, ink: INK.cyan, c: '░' }, // the dodger
  { w: 6, h: 4.2, hp: 4, v: 0.075, ink: INK.red, c: '▓' }, // the homing one
  { w: 2, h: 1.6, hp: 1, v: 0.26, ink: INK.green, c: '■' }, // the swarm
] as const;
const WORDS = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'RAMPAGE', 'UNSTOPPABLE', 'GODLIKE'];

export class Smash extends Game {
  private x = this.cols / 2;
  private y = this.rows * 0.8;
  private shots: { x: number; y: number; vx: number }[] = [];
  private foes: Foe[] = [];
  private bits = new Bits();
  private heat = 0;
  private spawn = 0.3;
  private kills = 0;
  private points = 0;
  private combo = 0;
  private comboT = 0;
  private bomb = 0;
  private boss: { x: number; y: number; hp: number; a: number; hit: number; beam: number; bx: number } | null = null;
  private beaten = 0;
  private readonly u = this.rows / 34;

  private kill(f: Foe) {
    const k = FOES[f.kind];
    this.kills++;
    this.points += 25 * (f.kind + 1) * Math.max(1, this.combo);
    this.combo = this.comboT > 0 ? Math.min(6, this.combo + 1) : 1;
    this.comboT = 1.5;
    this.shock(f.x, f.y, 1 + f.w * 0.3);
    this.bits.burst(this.rng, f.x, f.y, 12 + f.w * 3, 11 * this.u, '░■#/\\+*', [k.ink, k.ink, INK.hot], this.asp, 0, 0.8);
  }
  protected run(dt: number, input: Input) {
    const { cols, rows, u, asp } = this;
    this.comboT -= dt;
    this.bomb -= dt;
    // the pilot: follow the pointer, or line up with the nearest thing that falls
    let tx = input.x;
    let ty = input.y;
    if (!input.hand) {
      const t = this.boss ? { x: this.boss.x + Math.sin(this.t * 1.4) * cols * 0.12, y: 0 } : this.foes.reduce<Foe | null>((a, f) => (f.y < rows * 0.72 && (!a || f.y > a.y) ? f : a), null);
      tx = t ? t.x : cols * (0.5 + 0.25 * Math.sin(this.t));
      ty = rows * (0.8 + 0.04 * Math.sin(this.t * 2));
      if (this.boss && this.boss.beam > 0.9 && Math.abs(this.boss.bx - tx) < 9 * u * asp) tx = this.boss.bx + (tx > this.boss.bx ? 1 : -1) * 13 * u * asp;
    }
    this.x = clamp(approach(this.x, tx, input.hand ? 13 : 4.5, dt), 3, cols - 4);
    this.y = clamp(approach(this.y, ty, input.hand ? 10 : 4, dt), rows * 0.45, rows - 3);
    this.heat += dt;
    if (this.heat > 0.1) {
      this.heat = 0;
      this.shots.push({ x: this.x - 1, y: this.y - 1, vx: -0.4 }, { x: this.x + 1, y: this.y - 1, vx: 0.4 });
    }
    if (input.fire && this.bomb <= 0) {
      this.bomb = 1.6;
      this.shock(this.x, this.y, 7);
      for (const f of this.foes) f.hp -= 3;
      if (this.boss) (this.boss.hp -= 6), (this.boss.hit = 1);
    }
    for (const s of this.shots) (s.y -= rows * 1.5 * dt), (s.x += s.vx * dt);
    if (!this.boss) {
      this.spawn -= dt;
      if (this.spawn < 0 && this.kills < 9) {
        this.spawn = 0.36 + this.rng() * 0.3;
        const kind = this.rng() < 0.4 ? 0 : this.rng() < 0.4 ? 1 : this.rng() < 0.35 ? 2 : 3;
        const n = kind === 3 ? 3 : 1;
        const x = cols * (0.1 + 0.8 * this.rng());
        for (let i = 0; i < n; i++) this.foes.push({ x: x + i * 5 * u * asp, y: -3 - i, w: FOES[kind].w * u * asp, h: FOES[kind].h * u, hp: FOES[kind].hp, kind, ph: this.rng() * 6, hit: 0 });
      }
      if (this.kills >= 9 && !this.foes.length && !this.beaten) this.boss = { x: cols / 2, y: -8 * u, hp: 34, a: 0, hit: 0, beam: -1.2, bx: cols / 2 };
    }
    for (const f of this.foes) {
      const k = FOES[f.kind];
      f.hit = Math.max(0, f.hit - dt * 6);
      f.y += rows * k.v * dt;
      if (f.kind === 0) f.x += Math.sin(this.t * 3.4 + f.ph) * cols * 0.18 * dt;
      if (f.kind === 1) f.x += Math.sign(f.x - this.x || 1) * (Math.abs(f.x - this.x) < cols * 0.08 ? cols * 0.12 : 0) * dt;
      if (f.kind === 2) f.x += Math.sign(this.x - f.x) * cols * 0.05 * dt;
      f.x = clamp(f.x, f.w / 2 + 1, cols - f.w / 2 - 1);
      for (const s of this.shots)
        if (s.y > -50 && Math.abs(s.x - f.x) < f.w / 2 + 0.8 && Math.abs(s.y - f.y) < f.h / 2 + 0.9) {
          s.y = -99;
          f.hp--;
          f.hit = 1;
        }
      if (f.hp <= 0) this.kill(f);
      else if (Math.abs(f.x - this.x) < f.w / 2 + 2 && Math.abs(f.y - this.y) < f.h / 2 + 1) {
        f.hp = 0;
        this.combo = 0;
        this.shock(this.x, this.y, 4);
        this.bits.burst(this.rng, f.x, f.y, 20, 12 * u, '#+*', [FOES[f.kind].ink], asp);
      }
    }
    this.foes = this.foes.filter((f) => f.hp > 0 && f.y < rows + 4);
    const o = this.boss;
    if (o) {
      o.a += dt * (0.9 + (34 - o.hp) * 0.05);
      o.y = approach(o.y, rows * 0.27, 1.6, dt);
      o.x = cols / 2 + Math.sin(this.t * 0.7) * cols * 0.2;
      o.hit = Math.max(0, o.hit - dt * 8);
      o.beam += dt;
      if (o.beam < 1) o.bx = lerp(o.bx, o.x, 0.2);
      if (o.beam > 2.1) o.beam = -1;
      const R = rows * 0.17;
      for (const s of this.shots)
        if (s.y > -50 && Math.hypot((s.x - o.x) / asp, s.y - o.y) < R) {
          s.y = -99;
          o.hp--;
          o.hit = 1;
          if (this.rng() < 0.4) this.bits.burst(this.rng, s.x, s.y + 2, 2, 8 * u, '*+', [INK.gold], asp);
        }
      if (o.hp <= 0) {
        for (let i = 0; i < 4; i++) this.shock(o.x + (this.rng() - 0.5) * 20, o.y, 8);
        this.bits.burst(this.rng, o.x, o.y, 220, 26 * u, '█▓▒░#/\\+*', [INK.gold, INK.red, INK.hot, INK.amber], asp, 0, 1.6);
        this.boss = null;
        this.beaten = 1.6;
        this.points += 5000;
      }
    }
    if (this.beaten > 0) {
      this.beaten -= dt;
      if (this.beaten <= 0) {
        if (input.hand) this.won = true;
        this.kills = 0;
        this.beaten = 0;
      }
    }
    this.shots = this.shots.filter((s) => s.y > -2);
    if (this.rng() < dt * 60) this.bits.add({ x: this.x + (this.rng() - 0.5) * 2, y: this.y + 2, vx: 0, vy: 9 * u, c: this.rng() < 0.5 ? '"' : "'", ink: INK.amber, life: 0.3 });
    this.bits.step(dt);
  }
  draw(c: Cells) {
    const { cols, rows, u, asp } = this;
    for (let i = 0; i < 90; i++) {
      const z = 0.3 + hash2(i, 2, 5);
      c.ch(hash2(i, 1, 5) * cols, (hash2(i, 3, 5) * rows + this.t * z * rows * 0.16) % rows, z > 1.05 ? '+' : z > 0.7 ? '·' : '.', INK.dim, z * 0.6);
    }
    // the planet of the title screen, low on the horizon
    const R = rows * 1.55;
    const py = rows * 2.18;
    for (let y = Math.max(0, Math.floor(py - R)); y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const dx = (x + 0.5 - cols / 2) / asp;
        const d = Math.hypot(dx, y + 0.5 - py) / R;
        if (d > 1) continue;
        const n = valueNoise(dx * 0.17 + this.t * 0.16, (y - py) * 0.2, 9) * 0.7 + valueNoise(dx * 0.5 + this.t * 0.16, (y - py) * 0.5, 4) * 0.3;
        const lit = smoothstep(1, 0.93, d);
        c.ch(x, y, ' .:-=+*%'[Math.min(7, (n * 9 * (1 - lit * 0.55)) | 0)], n > 0.55 ? INK.cyan : INK.navy, 0.35 + 0.65 * (1 - lit));
      }
    for (const f of this.foes) {
      const k = FOES[f.kind];
      const ink = f.hit > 0.4 ? INK.hot : k.ink;
      c.fill(f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, k.c, ink, 0.9);
      if (f.w > 5) c.frame(f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, ink);
    }
    const o = this.boss;
    if (o) {
      if (o.beam > 0) {
        const on = o.beam > 1;
        const w = (on ? 9 : 2) * u * asp;
        for (let y = Math.round(o.y); y < rows; y++) for (let x = Math.round(o.bx - w / 2); x < o.bx + w / 2; x++) c.ch(x, y, on ? '█▓▒#'[(x * 7 + y * 3 + ((this.t * 30) | 0)) % 4] : ':', on ? INK.red : INK.amber, on ? 0.95 : 0.5);
      }
      const ink = o.hit > 0.4 ? INK.hot : INK.gold;
      [[0.17, 4, 1], [0.12, 4, -1.6], [0.07, 3, 2.4]].forEach(([r, n, v]) => {
        for (let i = 0; i < n; i++) {
          const p = (j: number) => [o.x + Math.cos(o.a * v + (j / n) * 6.283) * r * rows * asp, o.y + Math.sin(o.a * v + (j / n) * 6.283) * r * rows];
          const [a, b] = [p(i), p(i + 1)];
          c.line(a[0], a[1], b[0], b[1], ink, 1, r > 0.1 ? undefined : '#');
          c.line(a[0] + 1, a[1], b[0] + 1, b[1], ink, 0.7);
        }
      });
      c.fill(o.x - 1, o.y - 0.5, 3, 1, '●', INK.red);
      const w = Math.min(60, cols - 14);
      c.centre(1, 'SURT, THE GEOMETRY GOD', INK.gold);
      c.bar((cols - w) / 2, 2, w, o.hp / 34, INK.green);
    } else {
      c.text(2, 1, `POINTS ${this.points}`, INK.pale, 0.9);
      c.text(2, 2, `WAVE ${this.beaten ? 11 : 9 - (this.kills < 5 ? 1 : 0)}`, INK.dim, 0.9);
    }
    for (const s of this.shots) c.ch(s.x, s.y, '|', INK.cyan, 0.95);
    if (this.comboT > 0 && this.combo > 1 && !o) c.centre(rows * 0.36, `* ${WORDS[this.combo]} *`, INK.amber, Math.min(1, this.comboT));
    if (this.beaten) c.centre(rows * 0.36, 'S T A G E   C L E A R', INK.lime);
    this.bits.draw(c);
    const [x, y] = [Math.round(this.x), Math.round(this.y)];
    c.text(x - 1, y - 1, '/^\\', INK.pale);
    c.text(x - 2, y, '<# #>', INK.pale);
    c.text(x - 2, y + 1, '/_ _\\', INK.dim);
    c.ch(x, y, '@', INK.lime);
    this.hero = { x, y };
  }
}

// ── Gladiator Arena ──────────────────────────────────────────────────────────
interface Fighter {
  x: number;
  v: number;
  hp: number;
  walk: number;
  swing: number;
  hurt: number;
  guard: number;
  fall: number;
  hop: number;
  hv: number;
  landed: boolean;
}
const fighter = (x: number): Fighter => ({ x, v: 0, hp: 1, walk: 0, swing: -1, hurt: 0, guard: 0, fall: 0, hop: 0, hv: 0, landed: false });

export class Gladiator extends Game {
  private a = fighter(this.cols * 0.32);
  private b = fighter(this.cols * 0.68);
  private bits = new Bits();
  private think = 0;
  private plan = [0, 0];
  private over = 0;
  private wins = 0;
  /** as tall as the arena allows, but on a narrow screen never too long to lie down in it */
  private readonly H = Math.min(this.rows * 0.44, (this.cols / this.asp) * 0.42);
  private readonly floor = this.rows * 0.87;

  private hit(by: Fighter, on: Fighter, dir: number) {
    if (on.fall || by.landed) return;
    by.landed = true;
    const reach = this.H * this.asp * 0.78;
    if (Math.abs(on.x - by.x) > reach) return;
    const y = this.floor - this.H * 0.7;
    const block = on.guard > 0.5;
    on.hp = Math.max(0, on.hp - (block ? 0.03 : 0.15));
    on.v = dir * this.cols * (block ? 0.12 : 0.3);
    on.hurt = block ? 0 : 1;
    this.shock(on.x, y, block ? 1.6 : 3.4);
    this.bits.burst(this.rng, on.x - dir * 2, y, block ? 12 : 26, 12, block ? '*+' : "*+'`,", block ? [INK.hot, INK.gold] : [INK.red, INK.hot, INK.sand], this.asp, 26, 0.7);
    if (on.hp <= 0) {
      this.over = 2.4;
      this.shock(on.x, this.floor, 7);
    }
  }
  protected run(dt: number, input: Input) {
    const { a, b, cols, asp, H } = this;
    this.bits.step(dt);
    const near = H * asp * 0.6;
    this.think -= dt;
    if (this.think < 0) {
      this.think = 0.22 + this.rng() * 0.3;
      this.plan = [this.rng(), this.rng()];
    }
    const drive = (p: Fighter, q: Fighter, plan: number, me: boolean) => {
      const dir = Math.sign(q.x - p.x) || 1;
      const gap = Math.abs(q.x - p.x);
      let want = 0;
      let strike = false;
      if (me && input.hand) {
        want = clamp((input.x - p.x) / (cols * 0.05), -1, 1);
        if (gap < near * 0.72 && Math.sign(want) === dir) want = 0;
        strike = input.fire;
        p.guard = approach(p.guard, input.held && p.swing < 0 && !input.fire ? 1 : 0, 9, dt);
        if (input.y < this.rows * 0.25 && p.hop <= 0) p.hv = 2.6;
      } else {
        want = gap > near ? dir : plan < 0.2 ? -dir : 0;
        strike = gap < near * 1.15 && plan > (me ? 0.5 : input.hand ? 0.72 : 0.56) && p.swing < 0;
        p.guard = approach(p.guard, q.swing > 0 && q.swing < 0.5 && plan < 0.45 ? 1 : 0, 14, dt);
        if (plan > 0.97 && p.hop <= 0) p.hv = 2.4;
      }
      if (this.over) (want = 0), (strike = false);
      if (strike && p.swing < 0 && !p.hurt) (p.swing = 0), (p.landed = false);
      if (p.swing >= 0) {
        p.swing += dt * 2.5;
        if (p.swing > 0.44 && p.swing < 0.6) this.hit(p, q, dir);
        if (p.swing > 1) p.swing = -1;
      }
      p.hurt = Math.max(0, p.hurt - dt * 3.4);
      p.v = approach(p.v, want * cols * 0.2 * (p.swing >= 0 ? 0.5 : 1), p.hurt ? 3 : 9, dt);
      p.x = clamp(p.x + p.v * dt, cols * 0.1, cols * 0.9);
      p.walk += (p.v * dt * dir * 6.6) / (H * asp);
      p.hop = Math.max(0, p.hop + p.hv * dt);
      p.hv = p.hop > 0 ? p.hv - 8.4 * dt : 0;
      p.fall = p.hp <= 0 ? Math.min(1, p.fall + dt * 2.4) : 0;
      const room = H * asp * 0.95;
      if (p.fall) p.x = approach(p.x, clamp(p.x, room, cols - room), 5, dt);
    };
    drive(a, b, this.plan[0], true);
    drive(b, a, this.plan[1], false);
    // nobody walks through anybody
    const over = near * 0.62 - Math.abs(a.x - b.x);
    if (over > 0) {
      const d = Math.sign(b.x - a.x) || 1;
      a.x -= (d * over) / 2;
      b.x += (d * over) / 2;
    }
    if (this.over > 0) {
      this.over -= dt;
      if (this.over <= 0) {
        if (b.hp <= 0) this.wins++;
        if (input.hand && b.hp <= 0) this.won = true;
        this.a = fighter(cols * 0.3);
        this.b = fighter(cols * 0.7);
        this.over = 0;
      }
    }
  }
  draw(c: Cells) {
    const { cols, rows, asp, floor, H, t } = this;
    const top = rows * 0.2;
    // a desert behind a broken wall: mesas and slow clouds, then the stones, then the sand
    for (let y = 0; y < floor; y++)
      for (let x = 0; x < cols; x++) {
        const u = x / asp;
        const cloud = valueNoise(u * 0.09 + t * 0.12, y * 0.34, 3) * 0.65 + valueNoise(u * 0.24 + t * 0.12, y * 0.7, 8) * 0.35;
        if (cloud > 0.6 && y < rows * 0.42) c.ch(x, y, cloud > 0.72 ? '=' : cloud > 0.66 ? '-' : '.', INK.dim, 0.3 + cloud * 0.35);
        const mesa = rows * 0.62 - 6.5 * smoothstep(0.52, 0.6, valueNoise(u * 0.055, 2, 21)) - valueNoise(u * 0.3, 1, 5) * 1.6;
        if (y > mesa) c.ch(x, y, y < mesa + 1 ? '_' : ':;.'[(x * 5 + y * 3) % 3], INK.brick, 0.42);
        // the wall: high at the sides, gone in the middle
        const side = Math.abs(x / cols - 0.5) * 2;
        const wall = lerp(floor, top, smoothstep(0.3, 0.62, side)) + (hash2((u / 5) | 0, 1, 7) - 0.3) * 4;
        if (y > wall && side > 0.3) {
          const row = Math.floor(y / 2.5);
          const brick = Math.floor(u / 4 + (row % 2) * 0.5);
          const joint = y % 5 === (row % 2 ? 4 : 2) || Math.abs(u / 4 + (row % 2) * 0.5 - brick) < 0.1;
          c.ch(x, y, joint ? '_' : '#%#&'[(hash2(brick, row, 4) * 4) | 0], INK.sand, joint ? 0.3 : 0.38 + 0.3 * hash2(brick, row, 2));
        }
      }
    // columns, and banners that move
    for (const px of [0.36, 0.64]) {
      const x = px * cols;
      c.fill(x - 2.2 * asp, rows * 0.24, 4.4 * asp, 1.6, '▓', INK.gold, 0.8);
      for (let y = rows * 0.24 + 1.6; y < floor; y++) for (let i = -1.4 * asp; i < 1.4 * asp; i++) c.ch(x + i, y, '|H|!'[(Math.round(i + 20) * 3) % 4], INK.sand, 0.85 - Math.abs(i) * 0.12 - (i > 0 ? 0.15 : 0));
    }
    for (const px of [0.08, 0.2, 0.8, 0.92]) {
      const n = Math.round(rows * 0.3);
      for (let j = 0; j < n; j++) {
        const sway = Math.sin(t * 1.8 + j * 0.35 + px * 20) * j * 0.07;
        const w = 3.1 * asp - (j > n - 4 ? (j - n + 4) * asp : 0);
        for (let i = -w; i < w; i++) c.ch(px * cols + i + sway * asp, rows * 0.24 + j, j === 0 ? '=' : (i + j) % 3 | 0 ? '▒' : '░', px < 0.5 ? INK.lime : INK.red, 0.62 + 0.25 * Math.sin(i * 0.5 + t * 2 + j * 0.3));
      }
    }
    for (let y = Math.round(floor); y < rows; y++) for (let x = 0; x < cols; x++) c.ch(x, y, y === Math.round(floor) ? '▄' : '.,:`~'[(hash2(x, y, 6) * 5) | 0], INK.sand, y === Math.round(floor) ? 0.5 : 0.55 - (y - floor) * 0.05);

    const pose = (p: Fighter) => ({ walk: p.walk, stride: clamp(Math.abs(p.v) / (cols * 0.12)), swing: p.swing < 0 ? undefined : p.swing, lean: p.hurt * -1.2 + clamp(p.v / (cols * 0.4), -0.4, 0.4), guard: p.guard, fall: p.fall, lift: p.hop, crouch: p.guard * 0.5 });
    const A: Look = { body: INK.bone, legs: INK.sand, skin: INK.pale, head: '@', headInk: INK.lime, weapon: 'sword', weaponInk: INK.hot, shield: INK.lime, b: this.a.hurt > 0.6 ? 2 : 1 };
    const B: Look = { body: INK.red, legs: INK.brick, skin: INK.sand, head: 'O', headInk: INK.hot, weapon: 'sword', weaponInk: INK.hot, shield: INK.brick, plume: INK.red, b: this.b.hurt > 0.6 ? 2 : 1 };
    const d = Math.sign(this.b.x - this.a.x) || 1;
    // clear the air around them, so they read against the stones
    for (const p of [this.a, this.b]) limbClear(c, p.x, floor - H * (p.fall ? 0.12 : 0.5) - p.hop * H, H, Math.round(floor));
    figure(c, this.b.x, floor, H, -d, pose(this.b), B);
    const j = figure(c, this.a.x, floor, H, d, pose(this.a), A);
    for (const [p, f] of [[this.a, d], [this.b, -d]] as const)
      if (p.swing > 0.34 && p.swing < 0.7)
        for (let i = 0; i < 26; i++) {
          const an = 1.9 - ((p.swing - 0.34) / 0.3) * 2.4 + i * 0.045;
          c.ch(p.x + f * Math.cos(an) * H * 0.86 * asp, floor - H * 0.66 - Math.sin(an) * H * 0.62, i < 8 ? ')' : '·', INK.hot, 1 - i / 28);
        }
    this.bits.draw(c);
    const w = Math.floor(cols * 0.36);
    c.bar(3 + 2 * c.k, 1, w, this.a.hp, INK.lime);
    c.bar(cols - 3 - 2 * c.k - w, 1, w, this.b.hp, INK.red);
    c.say(2, 1, 'P1', INK.lime);
    c.say(cols - 2 - 2 * c.k, 1, 'P2', INK.red);
    c.centre(1, this.over ? 'K.O.' : 'VS', INK.gold);
    this.hero = j.head;
  }
}

function limbClear(c: Cells, x: number, y: number, h: number, floor: number) {
  for (let j = -h * 0.62; j < h * 0.56; j++)
    for (let i = -h * 0.46 * c.asp; i < h * 0.46 * c.asp; i++) {
      const d = Math.hypot(i / c.asp / 0.46, j / 0.62) / h;
      if (y + j >= floor) continue;
      if (d < 0.86 || (d < 1 && (Math.round(i + 99) + Math.round(j + 99)) % 2)) c.ch(x + i, y + j, ' ', INK.none);
    }
}
