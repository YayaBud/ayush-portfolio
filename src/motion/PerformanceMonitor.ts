// Frame-time statistics and a quality level 0..3 that the heavy consumers (hero particles) read.
// Degradation order: fewer samples → lower canvas resolution → slower secondary tasks. The reversible
// scroll transformation itself is never switched off.

const WINDOW = 90;

export class PerformanceMonitor {
  /** 3 = full, 0 = lowest. */
  quality = 3;
  private dts = new Float32Array(WINDOW);
  private n = 0;
  private good = 0;
  private lastChange = 0;
  /** rolling averages for the report */
  fps = 60;
  p95 = 16.7;
  worst = 0;
  workMs = 0;
  frames = 0;
  /** set by ?q=0..3 to pin the level while testing */
  pinned: number | null = null;

  constructor() {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q !== null && /^[0-3]$/.test(q)) {
      this.pinned = Number(q);
      this.quality = this.pinned;
    }
  }

  /** dt: ms between frames; work: ms spent inside tasks this frame; visible: whether the page is being watched */
  sample(dt: number, work: number, now: number) {
    if (dt > 250) return; // tab was suspended: not a measurement
    this.dts[this.n % WINDOW] = dt;
    this.n++;
    this.frames++;
    this.workMs += (work - this.workMs) * 0.05;
    this.worst = Math.max(dt, this.worst * 0.995);
    if (this.n % 30 !== 0 || this.n < WINDOW) return;
    const s = Array.from(this.dts).sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    this.fps = 1000 / avg;
    this.p95 = s[Math.floor(s.length * 0.95)];
    if (this.pinned !== null) return;
    if (now - this.lastChange < 2500) return;
    if (this.p95 > 26 && this.quality > 0) {
      this.quality--;
      this.lastChange = now;
      this.good = 0;
    } else if (this.p95 < 18.5) {
      if (++this.good > 12 && this.quality < 3) {
        this.quality++;
        this.lastChange = now;
        this.good = 0;
      }
    } else this.good = 0;
  }

  report() {
    return { fps: +this.fps.toFixed(1), p95ms: +this.p95.toFixed(1), worstMs: +this.worst.toFixed(1), workMs: +this.workMs.toFixed(2), quality: this.quality, frames: this.frames };
  }
}
