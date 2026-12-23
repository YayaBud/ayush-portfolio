// The years with depth: Emberglass, Cinderfall, Harvest & Haul, Kashi 2077, Pixel Toon. Each has a world in
// scenes.ts and puts its people, sparks and readouts over it as characters.

import { clamp, hash2, lerp, smoothstep } from '../lib/rng';
import { INK, type Cells } from './cells';
import { figure, limb, type Look, type Pose } from './figure';
import { Bits, Camera, Game, type Input, type View } from './game';

const ease = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

abstract class Deep extends Game {
  view: View = { cam: new Camera(), p: new Float32Array(24), focus: new Float32Array(8) };
  protected bits = new Bits();
  protected get cam() {
    return this.view.cam;
  }
  protected to(x: number, y: number, z: number) {
    return this.cam.to([x, y, z], this.cols, this.rows, this.asp);
  }
  protected set4(i: number, a: number, b = 0, c = 0, d = 0) {
    this.view.p.set([a, b, c, d], i * 4);
  }
  /** the scene darkens behind somebody of this height standing here */
  protected light(i: number, x: number, z: number, h: number) {
    const p = this.to(x, h * 0.52, z);
    this.view.focus.set([p.x, p.y, p.k * h * 0.44 * this.asp, p.k * h * 0.66], i * 4);
  }
  protected actor(c: Cells, x: number, z: number, height: number, face: number, pose: Pose, look: Look) {
    const p = this.to(x, 0, z);
    return figure(c, p.x, p.y, p.k * height, face, pose, look);
  }
}

// ── Emberglass ───────────────────────────────────────────────────────────────
interface Folk {
  x: number;
  home: number;
  face: number;
  walk: number;
  v: number;
  look: Look;
  says: string;
  till: number;
}
export class Emberglass extends Deep {
  private x = 0;
  private v = 0;
  private walk = 0;
  private face = 1;
  private jump = 0;
  private jv = 0;
  private cat = { x: 13, v: 0, face: -1, love: 0 };
  private folk: Folk[] = (
    [
      [7, INK.gold, INK.brick, 'Evening, traveller.'],
      [21, INK.cyan, INK.navy, 'The gate shuts at dusk.'],
      [31, INK.green, INK.sand, 'Mind the cat.'],
    ] as const
  ).map(([x, body, skirt, says], i) => ({ x, home: x, face: -1, walk: 0, v: 0, says, till: 0, look: { body, legs: INK.sand, skin: INK.bone, skirt, head: 'o', headInk: INK.bone, b: 0.9 - i * 0.05 } }));

  protected run(dt: number, input: Input) {
    const p = this.to(this.x, 0, 0);
    let want = 0;
    if (input.hand) want = clamp((input.x - p.x) / (this.cols * 0.12), -1, 1);
    else if (this.cat.love <= 0) want = 0.8;
    if (Math.abs(want) < 0.12) want = 0;
    this.v = ease(this.v, want * 4.6, 7, dt);
    this.x += this.v * dt;
    if (Math.abs(this.v) > 0.3) this.face = Math.sign(this.v);
    this.walk += this.v * this.face * dt * 3.1;
    this.jump = Math.max(0, this.jump + this.jv * dt);
    this.jv = this.jump > 0 ? this.jv - 9 * dt : 0;
    const cat = this.cat;
    const near = Math.abs(cat.x - this.x);
    if (cat.love > 0) {
      cat.love -= dt;
      if (this.rng() < dt * 7) {
        const q = this.to(cat.x, 0.8, 0);
        this.bits.add({ x: q.x + (this.rng() - 0.5) * 6, y: q.y, vx: (this.rng() - 0.5) * 3, vy: -5, c: '♥', ink: INK.red, life: 1.3 });
      }
      if (cat.love <= 0) {
        cat.x = this.x + 26 * (this.rng() < 0.5 && input.hand ? -1 : 1);
        if (input.hand) this.won = true;
      }
    } else if (near < 1.5 && (input.fire || !input.hand)) {
      cat.love = 1.9;
      this.v *= 0.2;
      this.shock(this.to(cat.x, 0, 0).x, this.to(cat.x, 0, 0).y - 3, 1.4);
    } else if (input.fire) {
      const f = this.folk.reduce((a, b) => (Math.abs(a.x - this.x) < Math.abs(b.x - this.x) ? a : b));
      if (Math.abs(f.x - this.x) < 3.2) f.till = this.t + 2.6;
      else if (this.jump <= 0) this.jv = 3.6;
    }
    cat.face = this.x < cat.x ? -1 : 1;
    for (const f of this.folk) {
      if (f.home < this.x - 24) f.home = f.x = f.home + 46;
      if (f.home > this.x + 24) f.home = f.x = f.home - 46;
      const go = f.home + Math.sin(this.t * 0.23 + f.home) * 4;
      f.v = f.till > this.t ? 0 : clamp(go - f.x, -1, 1);
      f.x += f.v * dt;
      f.walk += Math.abs(f.v) * dt * 3.4;
      f.face = f.till > this.t ? Math.sign(this.x - f.x) || 1 : Math.sign(f.v) || f.face;
      if (!input.hand && Math.abs(f.x - this.x) < 1.6 && f.till < this.t - 6) f.till = this.t + 2.2;
    }
    this.bits.step(dt);
    this.cam.look(0.03 * Math.sin(this.t * 0.2), -0.055);
    this.cam.pos = [lerp(this.cam.pos[0] || this.x, this.x + this.v * 0.35, 1 - Math.exp(-3 * dt)), 2.9, -9.4];
    this.cam.foc = Math.max(1.55, 2.15 * Math.min(1, this.cols / this.asp / this.rows / 1.7));
    this.cam.shift = 0.1;
    this.light(0, this.x, 0, 2.2);
    this.set4(0, 0.92 + 0.08 * Math.sin(this.t * 9) * Math.sin(this.t * 5.3));
  }
  draw(c: Cells) {
    // birds, high up
    for (let i = 0; i < 7; i++) {
      const x = (hash2(i, 1, 3) * this.cols + this.t * (4 + i)) % (this.cols + 8);
      c.text(x - 4, this.rows * (0.08 + 0.12 * hash2(i, 2, 3)) + Math.sin(this.t + i), Math.sin(this.t * 7 + i * 2) > 0 ? '\\v/' : '-v-', INK.dim, 0.8);
    }
    for (const f of this.folk) {
      const j = this.actor(c, f.x, 0.7, 2.05, f.face, { walk: f.walk, stride: Math.abs(f.v) * 0.6 }, f.look);
      if (f.till > this.t) {
        const w = f.says.length * c.k;
        const x = clamp(Math.round(j.head.x - w / 2), 4, this.cols - w - 5);
        const y = Math.max(2, Math.round(j.head.y) - 5 - c.k);
        c.fill(x - 3, y - 1, w + 6, 2 + c.k, ' ', INK.none);
        c.frame(x - 3, y - 1, w + 6, 2 + c.k, INK.pale);
        c.say(x, y, f.says, INK.pale);
        c.ch(j.head.x, y + c.k, 'v', INK.pale);
      }
    }
    const q = this.to(this.cat.x, 0, 0);
    const wag = Math.sin(this.t * 5) > 0;
    const [x, y] = [Math.round(q.x), Math.round(q.y)];
    if (q.k > 5 && this.cat.face < 0) {
      c.text(x - 4, y - 2, '^ ^', INK.amber);
      c.text(x - 5, y - 1, `(${this.cat.love > 0 ? '-.-' : 'o.o'})##`, INK.amber);
      c.text(x - 3, y, `"" ""${wag ? '~' : '/'}`, INK.amber);
    } else {
      c.text(x + 1, y - 2, '^ ^', INK.amber);
      c.text(x - 2, y - 1, `##(${this.cat.love > 0 ? '-.-' : 'o.o'})`, INK.amber);
      c.text(x - 3, y, `${wag ? '~' : '\\'}"" ""`, INK.amber);
    }
    const j = this.actor(c, this.x, 0, 2.2, this.face, { walk: this.walk, stride: clamp(Math.abs(this.v) / 4), lift: this.jump * 0.4, crouch: this.cat.love > 0 ? 1.6 : 0 }, { body: INK.bone, legs: INK.sand, skin: INK.bone, head: '@', headInk: INK.lime, cape: INK.red, weapon: undefined });
    c.ch(j.hand.x, j.hand.y + 1, '■', INK.hot);
    this.bits.draw(c);
    this.hero = j.head;
  }
}

// ── Cinderfall ───────────────────────────────────────────────────────────────
export class Cinderfall extends Deep {
  private th = -1.2;
  private om = 0;
  private r = 5.2;
  private hp = 1;
  private me = 1;
  private swing = -1;
  private landed = false;
  private cool = 0;
  private hurt = 0;
  private sting = 0;
  private phase = 0;
  private mode: 'watch' | 'wind' | 'strike' | 'open' | 'fall' = 'watch';
  private clock = 1.2;
  private mark = { x: 0, z: 0, r: 0 };
  private walk = 0;
  private slow = 0;

  protected run(dt0: number, input: Input) {
    this.slow = Math.max(0, this.slow - dt0);
    const dt = this.slow > 0 ? dt0 * 0.3 : dt0;
    const px = () => [Math.cos(this.th) * this.r, Math.sin(this.th) * this.r] as const;
    this.clock -= dt;
    this.cool -= dt;
    this.hurt = Math.max(0, this.hurt - dt * 4);
    this.sting = Math.max(0, this.sting - dt * 2.4);
    let want = input.hand ? clamp((input.x / this.cols - 0.5) * 3.2, -1, 1) : 0.35 * Math.sin(this.t * 0.5);
    const [mx, mz] = px();
    if (!input.hand && this.mode === 'wind' && this.clock < 0.5) want = Math.hypot(mx - this.mark.x, mz - this.mark.z) < this.mark.r + 0.5 ? 1 : want;
    this.om = ease(this.om, -want * 1.5, 6, dt);
    this.th += this.om * dt;
    this.walk += Math.abs(this.om) * dt * 5;
    // his turn
    if (this.mode === 'watch' && this.clock < 0) {
      this.mode = 'wind';
      this.clock = 0.95;
      const lead = this.th + this.om * 0.35;
      this.mark = { x: Math.cos(lead) * this.r, z: Math.sin(lead) * this.r, r: 1.7 };
    } else if (this.mode === 'wind' && this.clock < 0) {
      this.mode = 'strike';
      this.clock = 0.4;
      const q = this.to(this.mark.x, 0, this.mark.z);
      this.shock(q.x, q.y, 6);
      this.bits.burst(this.rng, q.x, q.y, 70, 24, "#*+'`^", [INK.red, INK.hot, INK.brick], this.asp, 40, 0.8);
      if (Math.hypot(mx - this.mark.x, mz - this.mark.z) < this.mark.r) {
        this.sting = 1;
        this.me = Math.max(0.15, this.me - 0.22);
      } else if (input.hand) this.slow = 0.35;
    } else if (this.mode === 'strike' && this.clock < 0) {
      this.mode = 'open';
      this.clock = 1.9;
    } else if (this.mode === 'open' && this.clock < 0) {
      this.mode = 'watch';
      this.clock = 0.9 + this.rng() * 0.8;
    } else if (this.mode === 'fall' && this.clock < 0) {
      if (input.hand) this.won = true;
      this.hp = this.me = 1;
      this.mode = 'watch';
      this.clock = 1.5;
    }
    // mine: a dash in, a cut, and back out
    const go = input.hand ? input.fire : this.mode === 'open' && this.rng() < dt * 5;
    if (go && this.swing < 0 && this.cool < 0 && this.mode !== 'fall') (this.swing = 0), (this.landed = false);
    if (this.swing >= 0) {
      this.swing += dt * 2.3;
      if (this.swing > 0.46 && !this.landed) {
        this.landed = true;
        this.hp = Math.max(0, this.hp - (this.mode === 'open' ? 0.17 : 0.09));
        this.hurt = 1;
        const q = this.to(0, 1.7, 0);
        this.shock(q.x, q.y, 5);
        this.bits.burst(this.rng, q.x, q.y, 46, 20, '*+#/\\', [INK.hot, INK.red, INK.gold], this.asp, 14, 0.7);
        if (this.hp <= 0) {
          this.mode = 'fall';
          this.clock = 2.6;
          this.slow = 0.8;
          this.shock(q.x, q.y, 9);
          this.bits.burst(this.rng, q.x, q.y, 180, 30, '%#*+/\\@', [INK.red, INK.hot, INK.bone, INK.gold], this.asp, 8, 1.7);
        }
      }
      if (this.swing > 1) (this.swing = -1), (this.cool = 0.12);
    }
    const near = this.swing >= 0 ? Math.sin(clamp(this.swing * 1.05) * Math.PI) : 0;
    this.r = 5.2 - 3 * smoothstep(0, 0.8, near);
    this.phase = ease(this.phase, this.hp > 0.66 ? 0 : this.hp > 0.33 ? 1 : 2, 2.2, dt);
    this.bits.step(dt);

    // low behind the shoulder, the boss in the middle
    const [x, z] = px();
    const out = this.th;
    const cr = 5.2 + 4.1;
    const side = 1.15;
    const jolt = this.hurt * 0.05 + this.sting * 0.12;
    this.cam.pos = [Math.cos(out) * cr - Math.sin(out) * side, 2.35 + Math.sin(this.t * 60) * jolt, Math.sin(out) * cr + Math.cos(out) * side];
    this.cam.look(Math.atan2(-this.cam.pos[0], -this.cam.pos[2]), -0.1 + Math.cos(this.t * 47) * jolt * 0.3, this.om * -0.02);
    this.cam.foc = 1.75;
    this.cam.shift = 0.03;
    this.set4(0, this.phase, 0, 0, this.sting);
    const wind = this.mode === 'wind';
    this.set4(1, this.mark.x, this.mark.z, wind || this.mode === 'strike' ? this.mark.r : 0, wind ? 1 - this.clock / 0.95 : 1);
    this.set4(2, x, z);
    this.light(0, 0, 0, 3.3);
    this.light(1, x, z, 1.8);
  }
  draw(c: Cells) {
    const { mode, cols, rows } = this;
    const [x, z] = [Math.cos(this.th) * this.r, Math.sin(this.th) * this.r];
    const wind = mode === 'wind' ? 1 - this.clock / 0.95 : 0;
    const boss = this.actor(c, 0, 0, 3.1, -1, {
      walk: this.t * 1.2, stride: mode === 'watch' ? 0.12 : 0,
      swing: mode === 'wind' ? wind * 0.32 : mode === 'strike' ? 0.36 + (0.4 - this.clock) * 1.1 : undefined, blow: 'slam',
      lean: this.hurt * -1.4 + (mode === 'open' ? 0.8 : 0), crouch: mode === 'open' ? 1 : 0, fall: mode === 'fall' ? clamp((2.6 - this.clock) * 1.6) : 0,
    }, { body: INK.bone, legs: INK.navy, skin: INK.red, head: 'M', headInk: INK.hot, weapon: 'long', weaponInk: INK.hot, shield: INK.gold, plume: INK.red, cape: INK.red, bulk: 1.35, b: 1 + this.hurt * 0.8 });
    if (wind > 0.15 && Math.sin(this.t * 40) > -0.3) c.centre(boss.head.y - 4, '!', INK.red);
    const me = this.actor(c, x, z, 1.75, 1, { walk: this.walk, stride: clamp(Math.abs(this.om)), swing: this.swing < 0 ? undefined : this.swing, lean: clamp(Math.abs(this.om), 0, 0.6) + (this.swing >= 0 ? 0.8 : 0) }, { body: INK.red, legs: INK.bone, skin: INK.bone, head: '@', headInk: INK.lime, weapon: 'sword', weaponInk: INK.hot, cape: INK.blue });
    // the blade leaves its path in the air
    if (this.swing > 0.36 && this.swing < 0.85) {
      const k = (this.swing - 0.36) / 0.49;
      const q = this.to(x, 1.1, z);
      for (let i = 0; i < 90; i++) {
        const a = 2.6 - k * 4.4 + i * 0.03;
        const R = q.k * (1.35 + 0.18 * Math.sin(i * 0.2));
        for (let w = 0; w < 3; w++) c.ch(q.x + Math.cos(a) * (R + w) * this.asp, q.y - Math.sin(a) * (R + w) * 0.62, i < 22 ? '#' : i < 50 ? '/' : '·', w === 1 ? INK.hot : INK.red, 1 - i / 95);
      }
    }
    this.bits.draw(c);
    const w = Math.min(64, cols - 12);
    c.centre(1, 'THE SENTINEL', INK.bone);
    c.bar((cols - w) / 2, 1 + c.k, w, this.hp, INK.red);
    c.centre(3 + c.k, mode === 'open' ? 'THE SENTINEL IS OPEN.' : mode === 'watch' ? 'THE SENTINEL WATCHES.' : mode === 'fall' ? 'CINDERFALL' : '', mode === 'open' ? INK.lime : INK.dim);
    c.bar(2, rows - 2, Math.round(cols * 0.18), this.me, INK.cyan);
    this.hero = me.head;
  }
}

// ── Harvest & Haul ───────────────────────────────────────────────────────────
const F = 96;
const SIZE = 48;
export class Harvest extends Deep {
  view: View = { cam: new Camera(), p: new Float32Array(24), focus: new Float32Array(8), map: { data: new Uint8Array(F * F).fill(255), dirty: true } };
  private x = -19;
  private z = -20;
  private a = 0;
  private turn = 0;
  private load = 0;
  private coins = 0;
  private reel = 0;
  private lane = 0;
  private dir = 1;
  private ca = 0;
  private pops: { t: number; s: string; x: number; y: number }[] = [];
  private full = 0;

  protected run(dt: number, input: Input) {
    const L = 21;
    let want: number;
    if (input.hand) want = clamp((input.x / this.cols - 0.5) * 3, -1, 1) * 1.5;
    else {
      // up one lane, round, down the next
      const tx = -19 + this.lane * 5.3;
      if (this.dir * this.z > L - 2.5) {
        this.lane = (this.lane + 1) % 8;
        this.dir = -this.dir;
      }
      const aim = Math.atan2(clamp(tx - this.x, -5, 5) * 0.32, this.dir);
      want = clamp(angle(aim - this.a) * 2.6, -1.7, 1.7);
    }
    // the fence turns the wheel, whoever drives
    const [fx, fz] = [Math.sin(this.a), Math.cos(this.a)];
    if ((Math.abs(this.x) > L && this.x * fx > 0) || (Math.abs(this.z) > L && this.z * fz > 0)) {
      const s = Math.sign(angle(Math.atan2(-this.x, -this.z) - this.a)) || 1;
      if (input.hand) want = s * 2.4;
    }
    this.turn = ease(this.turn, want, 5, dt);
    this.a += this.turn * dt;
    const v = this.full > 0 ? 1.5 : 7.4 - Math.abs(this.turn) * 1.6;
    this.x = clamp(this.x + Math.sin(this.a) * v * dt, -24, 24);
    this.z = clamp(this.z + Math.cos(this.a) * v * dt, -24, 24);
    this.reel += dt * 5;
    // cut what the header passes over
    const map = this.view.map!;
    let cut = 0;
    const [cx, cz] = [Math.cos(this.a), Math.sin(this.a)];
    for (let i = -2.9; i <= 2.9; i += 0.35)
      for (let j = 2.2; j <= 3.2; j += 0.35) {
        const gx = Math.floor(((this.x + cx * i + cz * j) / SIZE + 0.5) * F);
        const gz = Math.floor(((this.z - cz * i + cx * j) / SIZE + 0.5) * F);
        if (gx < 0 || gz < 0 || gx >= F || gz >= F) continue;
        const o = gz * F + gx;
        if (map.data[o] > 40) {
          map.data[o] = 0;
          cut++;
        }
      }
    if (cut) {
      map.dirty = true;
      this.load = Math.min(1, this.load + cut / 1500);
      const q = this.to(this.x + cz * 3, 0.9, this.z + cx * 3);
      for (let i = 0; i < Math.min(9, cut); i++) this.bits.add({ x: q.x + (this.rng() - 0.5) * q.k * 6 * this.asp, y: q.y, vx: (this.rng() - 0.5) * 26, vy: -9 - this.rng() * 12, c: "'`,\"~*"[(this.rng() * 6) | 0], ink: this.rng() < 0.7 ? INK.gold : INK.hot, life: 0.9, g: 26 });
    }
    // what was cut grows back once nobody can see it happen
    if (this.rng() < dt * 40) {
      const o = (this.rng() * F * F) | 0;
      const dx = ((o % F) / F - 0.5) * SIZE - this.x;
      const dz = (Math.floor(o / F) / F - 0.5) * SIZE - this.z;
      if (map.data[o] === 0 && dx * Math.sin(this.ca) + dz * Math.cos(this.ca) < -14) {
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (o + j * F + i >= 0 && o + j * F + i < F * F) map.data[o + j * F + i] = 255;
        map.dirty = true;
      }
    }
    if (this.load >= 1 && !this.full) {
      this.full = 1.5;
      this.coins += 480;
      const q = this.to(this.x, 3, this.z);
      this.shock(q.x, q.y, 5);
      this.bits.burst(this.rng, q.x, q.y, 110, 26, '$$o●', [INK.gold, INK.amber, INK.hot], this.asp, 40, 1.3);
      this.pops.push({ t: 1.4, s: '+480', x: q.x, y: q.y - 6 });
    }
    if (this.full > 0) {
      this.full -= dt;
      this.load = Math.max(0, this.full / 1.5);
      if (this.full <= 0) {
        this.full = this.load = 0;
        if (input.hand) this.won = true;
      }
    }
    for (const p of this.pops) (p.t -= dt), (p.y -= dt * 5);
    this.pops = this.pops.filter((p) => p.t > 0);
    this.bits.step(dt);

    this.ca += angle(this.a - this.ca) * (1 - Math.exp(-2.2 * dt));
    const back = 9.6;
    this.cam.pos = [this.x - Math.sin(this.ca) * back, 6.4, this.z - Math.cos(this.ca) * back];
    this.cam.look(this.ca, -0.36, this.turn * 0.02);
    this.cam.foc = 1.6;
    this.set4(0, this.x, this.z, Math.cos(this.a), Math.sin(this.a));
    this.set4(1, this.reel, this.load, v);
  }
  draw(c: Cells) {
    const q = this.to(this.x + Math.sin(this.a) * 0.9, 3.05, this.z + Math.cos(this.a) * 0.9);
    // crows leave as the machine comes
    for (let i = 0; i < 5; i++) {
      const k = (this.t * 0.11 + i * 0.21) % 1;
      c.text(this.cols * (0.1 + 0.8 * hash2(i, 4, 1) + (k - 0.5) * 0.3), this.rows * (0.3 - k * 0.26), Math.sin(this.t * 11 + i) > 0 ? '^v^' : 'v^v', INK.dim, 1 - k);
    }
    this.bits.draw(c);
    c.ch(q.x, q.y, '@', INK.lime);
    const w = Math.min(30, Math.round(this.cols * 0.25));
    c.fill(1, 1, w + 9 * c.k, 1 + 2 * c.k, ' ', INK.none);
    c.say(2, 1, `COINS  ${200 + this.coins}`, INK.gold);
    c.say(2, 1 + c.k, 'HOPPER', INK.pale);
    c.fill(2 + 7 * c.k, 1 + c.k, w, c.k, '░', INK.faint);
    c.fill(2 + 7 * c.k, 1 + c.k, w * this.load, c.k, '█', INK.lime);
    for (const p of this.pops) c.say(p.x - 2 * c.k, p.y, p.s, INK.gold, Math.min(1, p.t * 2));
    this.hero = { x: q.x, y: q.y };
  }
}

// ── Kashi 2077 ───────────────────────────────────────────────────────────────
interface Bot {
  x: number;
  z: number;
  ph: number;
  hp: number;
  hit: number;
}
export class Kashi extends Deep {
  private x = 0;
  private z = 0;
  private yaw = 0;
  private pitch = 0;
  private hop = 0;
  private hv = 0;
  private speed = 9;
  private aim = { x: this.cols / 2, y: this.rows / 2 };
  private kick = 0;
  private flash = 0;
  private cool = 0;
  private shells = 2;
  private score = 0;
  private word = { t: 0, s: '', x: 0, y: 0 };
  private bots: Bot[] = [0, 1, 2].map((i) => ({ x: [-1.6, 1.9, 0.2][i], z: 16 + i * 11, ph: i * 2, hp: 1, hit: 0 }));

  private at(b: Bot) {
    const up = Math.max(0, Math.sin(this.t * 3.1 + b.ph)) * 0.5;
    return { base: this.to(b.x, up, b.z), mid: this.to(b.x, up + 1.15, b.z), up };
  }
  protected run(dt: number, input: Input) {
    const { cols, rows } = this;
    this.cool -= dt;
    this.kick = Math.max(0, this.kick - dt * 3.6);
    this.flash = Math.max(0, this.flash - dt * 9);
    this.word.t -= dt;
    const target = this.bots.filter((b) => b.z > this.z + 3).sort((a, b) => a.z - b.z)[0];
    let fire = input.fire;
    if (input.hand) {
      this.aim.x = ease(this.aim.x, input.x, 26, dt);
      this.aim.y = ease(this.aim.y, input.y, 26, dt);
    } else {
      const m = target && this.at(target).mid;
      const k = m && m.z > 0 && m.z < 24 ? 1 : 0;
      this.aim.x = ease(this.aim.x, k ? m!.x : cols * (0.5 + 0.16 * Math.sin(this.t * 0.7)), 4, dt);
      this.aim.y = ease(this.aim.y, k ? m!.y : rows * 0.5, 4, dt);
      fire = !!k && m!.z < 13 && Math.abs(this.aim.x - m!.x) < m!.k * 0.5 * this.asp;
    }
    const nx = this.aim.x / cols - 0.5;
    const ny = this.aim.y / rows - 0.5;
    this.yaw = ease(this.yaw, nx * 0.62, 5, dt);
    this.pitch = ease(this.pitch, -ny * 0.24, 5, dt);
    // hop on every landing: speed is kept, and held keys gain some
    if (this.hop <= 0 && this.hv <= 0) {
      this.hv = 3.5;
      this.speed = Math.min(15, this.speed + 0.7);
    }
    this.hop += this.hv * dt;
    this.hv -= 11 * dt;
    if (this.hop < 0) (this.hop = 0), (this.hv = 0);
    this.speed = ease(this.speed, 11, 0.4, dt);
    this.z += this.speed * dt;
    this.x = ease(this.x, clamp(nx * 5, -2, 2), 1.4, dt);
    if (fire && this.cool < 0) {
      this.shells--;
      this.cool = this.shells > 0 ? 0.34 : 1.05;
      if (this.shells <= 0) this.shells = 2;
      this.kick = this.flash = 1;
      this.speed = Math.max(4, this.speed - 3.2); // the barrels push back
      this.shock(this.aim.x, this.aim.y, 2.6);
      this.bits.burst(this.rng, this.aim.x, this.aim.y, 16, 16, "*+'.", [INK.hot, INK.amber], this.asp, 20, 0.4);
      for (const b of this.bots) {
        const m = this.at(b).mid;
        if (m.z < 1 || b.hp <= 0 || Math.abs(this.aim.x - m.x) > m.k * 0.85 * this.asp || Math.abs(this.aim.y - m.y) > m.k * 1.3) continue;
        b.hp = 0;
        b.hit = 1;
        this.score++;
        this.shock(m.x, m.y, 5);
        this.bits.burst(this.rng, m.x, m.y, 90, 24, '#%&*+/\\=', [INK.sand, INK.amber, INK.red, INK.hot], this.asp, 26, 1);
        this.word = { t: 0.75, s: ['DHADAM!', 'DHANY!', 'THANY!'][this.score % 3], x: m.x + (m.x > cols / 2 ? -1 : 1) * cols * 0.16, y: m.y - rows * 0.12 };
        if (input.hand && this.score >= 5) this.won = true;
        break;
      }
      if (!input.hand && this.score > 99) this.score = 0;
    }
    for (const b of this.bots) {
      b.hit = Math.max(0, b.hit - dt * 3);
      b.x += Math.cos(this.t * 0.9 + b.ph) * dt * 1.6;
      if (b.z < this.z + 1.2 || (b.hp <= 0 && b.hit <= 0)) Object.assign(b, { z: Math.max(this.z + 24, ...this.bots.map((q) => q.z + 9)), hp: 1, x: (this.rng() - 0.5) * 4 });
    }
    this.bits.step(dt);
    this.cam.pos = [this.x, 1.62 + this.hop * 1.15, this.z];
    this.cam.look(this.yaw, this.pitch + this.kick * 0.05 + 0.05, -nx * 0.09 + (this.hop > 0 ? 0.012 : 0));
    this.cam.foc = 1.32 - (this.speed - 11) * 0.02;
    this.set4(0, this.flash);
  }
  draw(c: Cells) {
    const { cols, rows, asp } = this;
    for (const b of [...this.bots].sort((p, q) => q.z - p.z)) {
      const { base, mid } = this.at(b);
      if (base.z < 1.2 || b.hp <= 0) continue;
      const near = clamp(1.25 - base.z / 46, 0.35, 1);
      figure(c, base.x, base.y, base.k * 1.95, b.x > this.x ? -1 : 1, { walk: this.t * 9 + b.ph, stride: 0.7, guard: 1 }, { body: INK.sand, legs: INK.brick, skin: INK.sand, head: 'o', headInk: INK.hot, shield: undefined, b: near });
      if (base.k > 3) {
        c.text(mid.x - 1, mid.y, '(o)', INK.red);
        if (base.k > 6) c.text(mid.x - 2, mid.y - 1, '.---.', INK.red, 0.8), c.text(mid.x - 2, mid.y + 1, "'---'", INK.red, 0.8);
      }
    }
    this.bits.draw(c);
    // the double barrel, low right, following the aim with some weight
    const sway = Math.sin(this.z * 0.5) * rows * 0.012;
    const kx = this.kick * this.kick;
    const mx = lerp(cols * 0.6, this.aim.x, 0.22) + kx * cols * 0.02;
    const my = rows * 0.75 + (this.aim.y - rows / 2) * 0.1 + sway - kx * rows * 0.1;
    const bx = cols * 0.79 + kx * cols * 0.03;
    const by = rows * 1.1 + sway + kx * rows * 0.05;
    const R = rows * 0.03;
    if (this.flash > 0.15) {
      const f = this.flash * rows * 0.2;
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * 6.283 + this.score;
        const l = f * (i % 2 ? 1 : 0.55);
        c.line(mx, my, mx + Math.cos(a) * l * asp, my + Math.sin(a) * l, i % 2 ? INK.hot : INK.amber, 1, i % 2 ? '#' : '*');
      }
    }
    limb(c, mx - R * asp, my, bx - R * 1.4 * asp, by, R * 0.95, R * 1.35, INK.dim, 0.95);
    limb(c, mx + R * asp, my, bx + R * 1.4 * asp, by, R * 0.95, R * 1.35, INK.pale, 0.72);
    c.line(mx, my, bx, by, INK.hot, 0.9, '=');
    c.ch(mx - R * asp, my, '●', INK.faint, 0.7);
    c.ch(mx + R * asp, my, '●', INK.faint, 0.7);
    // a hand on the pump, wraps and bangles
    const gx = lerp(mx, bx, 0.45);
    const gy = lerp(my, by, 0.45);
    limb(c, gx - R * 4.6 * asp, rows * 1.08, gx - R * 0.6 * asp, gy + R * 0.7, R * 2.1, R * 1.5, INK.sand);
    for (const [k, ink] of [[0.3, INK.red], [0.42, INK.gold], [0.54, INK.red]] as const) {
      const hx = lerp(gx - R * 4.6 * asp, gx - R * 0.6 * asp, k);
      const hy = lerp(rows * 1.08, gy + R * 0.7, k);
      c.line(hx - R * 1.3 * asp, hy - R * 0.9, hx + R * 1.3 * asp, hy + R * 0.9, ink, 1, '%');
      c.line(hx - R * 1.3 * asp + 1, hy - R * 0.9, hx + R * 1.3 * asp + 1, hy + R * 0.9, ink, 0.85, '#');
    }
    if (this.word.t > 0) {
      const s = this.word.s;
      const n = (s.length * 2 - 1) * c.k;
      const x = Math.round(clamp(this.word.x - n / 2, 4, cols - n - 5));
      const y = Math.round(clamp(this.word.y, 3, rows - 6));
      c.fill(x - 3, y - 1, n + 6, 2 + c.k, ' ', INK.none);
      c.text(x - 3, y - 1, '\\' + '^'.repeat(n + 4) + '/', INK.amber);
      c.say(x, y, [...s].join(' '), INK.hot);
      c.text(x - 3, y + c.k, '/' + 'v'.repeat(n + 4) + '\\', INK.amber);
    }
    // the reticle is a pair of brackets, as in the game
    const [ax, ay] = [Math.round(this.aim.x), Math.round(this.aim.y)];
    const g = 4 + Math.round(kx * 4);
    for (const s of [-1, 1]) {
      c.ch(ax + s * (g - 1), ay - 1, s < 0 ? '/' : '\\', INK.bone);
      c.ch(ax + s * g, ay, s < 0 ? '(' : ')', INK.bone);
      c.ch(ax + s * (g - 1), ay + 1, s < 0 ? '\\' : '/', INK.bone);
    }
    c.ch(ax, ay, '@', INK.lime);
    const h = 3 * c.k;
    c.fill(1, rows - h - 1, 13 * c.k + 2, h + 1, ' ', INK.none);
    c.say(2, rows - h - 1, `SPEED ${this.speed.toFixed(1).padStart(5)}`, INK.gold);
    c.say(2, rows - h - 1 + c.k, `SHELLS ${'▌'.repeat(this.shells)}`, INK.gold);
    c.say(2, rows - h - 1 + 2 * c.k, `BOTS  ${String(this.score).padStart(5)}`, INK.dim);
    this.hero = { x: ax, y: ay };
  }
}

// ── Pixel Toon ───────────────────────────────────────────────────────────────
export class Yard extends Deep {
  private x = -2.5;
  private z = -2.5;
  private v = 0;
  private walk = 0;
  private face = 1;
  private swing = -1;
  private landed = false;
  private combo = 0;
  private hits = 0;
  private rest = 0.6;
  private aimAt = 1;
  private ring = { x: 0, z: 0, r: 0, a: 0 };
  private jolt = 0;
  private dummies = [
    { x: -3.4, z: 3.1, a: 0, w: 0, f: 0 },
    { x: 1.4, z: 3.6, a: 0, w: 0, f: 0 },
    { x: 4.1, z: -0.6, a: 0, w: 0, f: 0 },
  ];
  private skull = { a: 0, x: 0, z: 0, gone: 0 };
  private nums: { t: number; n: number; x: number; y: number; big: boolean }[] = [];
  private leaves = Array.from({ length: 70 }, (_, i) => ({ x: hash2(i, 1, 9), y: hash2(i, 2, 9), v: 0.05 + 0.08 * hash2(i, 3, 9), ph: hash2(i, 4, 9) * 6.28 }));

  protected run(dt: number, input: Input) {
    const goal = { x: this.x, z: this.z };
    let fire = input.fire;
    if (input.hand) {
      const g = this.cam.ground(input.x, input.y, this.cols, this.rows, this.asp);
      if (g) Object.assign(goal, g);
    } else {
      this.rest -= dt;
      const d = this.dummies[this.aimAt];
      const dx = d.x - this.x;
      const dz = d.z - this.z;
      const l = Math.hypot(dx, dz) || 1;
      goal.x = d.x - (dx / l) * 1.35;
      goal.z = d.z - (dz / l) * 1.35;
      fire = l < 1.75 && this.rest < 0;
      if (fire) {
        this.rest = 1.15;
        if (this.hits % 2 === 1) this.aimAt = (this.aimAt + 1) % 3;
      }
    }
    const l0 = Math.hypot(goal.x, goal.z);
    if (l0 > 6.8) (goal.x *= 6.8 / l0), (goal.z *= 6.8 / l0);
    const dx = goal.x - this.x;
    const dz = goal.z - this.z;
    const l = Math.hypot(dx, dz);
    const want = this.swing >= 0 ? 0 : clamp(l * 2.4, 0, 1) * (l < 0.18 ? 0 : 1) * 4.6;
    this.v = ease(this.v, want, 9, dt);
    if (l > 0.02) {
      const s = Math.min(l, this.v * dt);
      this.x += (dx / l) * s;
      this.z += (dz / l) * s;
    }
    this.walk += this.v * dt * 3.2;
    const a = this.to(this.x, 0, this.z);
    const b = this.to(goal.x, 0, goal.z);
    if (this.v > 0.5 && Math.abs(b.x - a.x) > 1) this.face = Math.sign(b.x - a.x);
    if (fire && this.swing < 0) {
      this.swing = 0;
      this.landed = false;
      const t = this.dummies.reduce((p, q) => (Math.hypot(p.x - this.x, p.z - this.z) < Math.hypot(q.x - this.x, q.z - this.z) ? p : q));
      const q = this.to(t.x, 0, t.z);
      if (Math.hypot(t.x - this.x, t.z - this.z) < 2.6) this.face = Math.sign(q.x - a.x) || this.face;
    }
    const sk = this.skull;
    if (this.swing >= 0) {
      this.swing += dt * 1.75;
      if (this.swing > 0.5 && !this.landed) {
        this.landed = true;
        const q = this.to(this.x, 0, this.z);
        const hx = q.x + this.face * q.k * 1.1 * this.asp;
        this.shock(hx, q.y, 7);
        this.jolt = 1;
        this.ring = { x: this.x, z: this.z, r: 0.4, a: 1 };
        this.bits.burst(this.rng, hx, q.y - 1, 80, 26, "#*+'`,^", [INK.gold, INK.hot, INK.amber, INK.sand], this.asp, 44, 0.9);
        let any = false;
        for (const d of this.dummies) {
          const r = Math.hypot(d.x - this.x, d.z - this.z);
          if (r > 2.5) continue;
          any = true;
          d.w += (this.to(d.x, 0, d.z).x > a.x ? -1 : 1) * 7;
          d.f = 1;
          const m = this.to(d.x, 2.7, d.z);
          this.combo++;
          const n = 24 + ((this.rng() * 26) | 0);
          this.nums.push({ t: 1, n, x: m.x, y: m.y, big: n > 42 });
        }
        if (sk.gone <= 0 && Math.hypot(sk.x - this.x, sk.z - this.z) < 2.6) {
          sk.gone = 3.5;
          any = true;
          const m = this.to(sk.x, 1.4, sk.z);
          this.shock(m.x, m.y, 6);
          this.bits.burst(this.rng, m.x, m.y, 100, 24, '^*#"\'(', [INK.red, INK.amber, INK.hot], this.asp, -14, 1.2);
          this.nums.push({ t: 1, n: 66, x: m.x, y: m.y - 3, big: true });
        }
        if (any) this.hits++;
        if (input.hand && this.hits >= 5) this.won = true;
      }
      if (this.swing > 1) this.swing = -1;
    }
    this.jolt = Math.max(0, this.jolt - dt * 4);
    this.ring.r += dt * 8;
    this.ring.a = Math.max(0, this.ring.a - dt * 1.7);
    this.dummies.forEach((d, i) => {
      d.w += (-d.a * 95 - d.w * 5) * dt;
      d.a = clamp(d.a + d.w * dt, -0.7, 0.7);
      d.f = Math.max(0, d.f - dt * 5);
      this.set4(i, d.x, d.z, d.a, d.f);
    });
    this.set4(3, this.ring.x, this.ring.z, this.ring.r, this.ring.a);
    this.set4(4, this.x, this.z);
    this.light(0, this.x, this.z, 2);
    // the skull keeps circling her
    sk.a += dt * 0.8;
    sk.gone -= dt;
    sk.x = ease(sk.x, this.x + Math.cos(sk.a) * 3.1, 1.6, dt);
    sk.z = ease(sk.z, this.z + Math.sin(sk.a) * 3.1, 1.6, dt);
    if (sk.gone <= 0 && this.rng() < dt * 60) {
      const m = this.to(sk.x, 1.9, sk.z);
      this.bits.add({ x: m.x + (this.rng() - 0.5) * 8, y: m.y, vx: (this.rng() - 0.5) * 4, vy: -7 - this.rng() * 7, c: '^*("\''[(this.rng() * 5) | 0], ink: this.rng() < 0.5 ? INK.amber : INK.red, life: 0.7 });
    }
    for (const n of this.nums) (n.t -= dt * 0.9), (n.y -= dt * 7 * n.t);
    this.nums = this.nums.filter((n) => n.t > 0);
    this.bits.step(dt);

    const yaw = Math.PI / 4;
    const pitch = -0.47;
    const D = 9.6 * Math.max(1, 0.95 / Math.max(0.6, this.cols / this.asp / this.rows));
    const tx = this.x * 0.35 + 0.2;
    const tz = this.z * 0.35 + 0.5;
    this.cam.pos = [tx - Math.sin(yaw) * Math.cos(pitch) * D, 1.1 - Math.sin(pitch) * D + Math.sin(this.t * 70) * this.jolt * 0.08, tz - Math.cos(yaw) * Math.cos(pitch) * D];
    this.cam.look(yaw, pitch);
    this.cam.foc = 2.9;
  }
  draw(c: Cells) {
    const { cols, rows, t } = this;
    const sk = this.skull;
    const skull = () => {
      if (sk.gone > 0) return;
      const m = this.to(sk.x, 1.5 + Math.sin(t * 3) * 0.15, sk.z);
      const [x, y] = [Math.round(m.x), Math.round(m.y)];
      c.text(x - 3, y - 2, '.-"""-.', INK.hot);
      c.text(x - 3, y - 1, '/     \\', INK.hot);
      c.text(x - 3, y, '|() ()|', INK.hot);
      c.text(x - 2, y, '()', INK.red);
      c.text(x + 1, y, '()', INK.red);
      c.text(x - 3, y + 1, '\\  ^  /', INK.hot);
      c.text(x - 2, y + 2, 'HHHHH', INK.bone);
    };
    // nearer to the camera is further down the diagonal
    const behind = sk.x + sk.z > this.x + this.z;
    if (behind) skull();
    const j = this.actor(c, this.x, this.z, 1.95, this.face, { walk: this.walk, stride: clamp(this.v / 4), swing: this.swing < 0 ? undefined : this.swing, blow: 'slam', lean: this.v * 0.08 + (this.swing > 0.35 ? 0.9 : 0) }, { body: INK.green, legs: INK.brick, skin: INK.bone, skirt: INK.green, head: '@', headInk: INK.lime, weapon: 'hammer', weaponInk: INK.cyan, cape: INK.blue });
    if (this.swing > 0.36 && this.swing < 0.72) {
      const q = this.to(this.x, 1.1, this.z);
      const k = (this.swing - 0.36) / 0.36;
      for (let i = 0; i < 60; i++) {
        const a = 2.4 - k * 3.4 + i * 0.03;
        const R = q.k * 1.5;
        for (let w = 0; w < 2; w++) c.ch(q.x + this.face * Math.cos(a) * (R + w) * this.asp, q.y - Math.sin(a) * (R + w) * 0.9, i < 16 ? '%' : '·', w ? INK.gold : INK.hot, 1 - i / 64);
      }
    }
    if (!behind) skull();
    this.bits.draw(c);
    for (const l of this.leaves) {
      const y = (l.y + t * l.v) % 1;
      const x = l.x + Math.sin(t * 1.3 + l.ph) * 0.02 - t * 0.012;
      c.ch((((x % 1) + 1) % 1) * cols, y * rows, ",'`~\""[(Math.floor(t * 4 + l.ph * 3)) % 5], l.v > 0.09 ? INK.gold : INK.amber, 0.55 + l.v * 4);
    }
    for (const n of this.nums) {
      if (n.big && rows > 44) c.big(n.x - 6, n.y - 3, String(n.n), 1, INK.gold, Math.min(1, n.t * 2));
      else c.say(n.x - c.k, n.y, String(n.n), INK.gold, Math.min(1, n.t * 2));
    }
    this.hero = j.head;
  }
}
