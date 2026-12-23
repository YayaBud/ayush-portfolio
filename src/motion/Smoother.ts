// Glide for the mouse wheel and for jumps. A notched wheel moves the page in steps; on a page whose every layer
// follows the scroll those steps are what reads as cuts. Touch, trackpads, the scrollbar and the keyboard stay native.

import { clamp } from '../lib/rng';

class Smoother {
  private at = 0;
  private to = 0;
  private live = false;
  private jump: { from: number; to: number; t: number; ms: number } | null = null;
  private wake: () => void = () => {};
  private reduced: () => boolean = () => false;

  private max() {
    return document.documentElement.scrollHeight - window.innerHeight;
  }

  attach(wake: () => void, reduced: () => boolean) {
    this.wake = wake;
    this.reduced = reduced;
    window.addEventListener('wheel', this.onWheel, { passive: false });
    document.addEventListener('click', this.onClick);
    // any other way of moving the page wins at once
    for (const ev of ['pointerdown', 'touchstart', 'keydown'] as const) window.addEventListener(ev, this.stop, { passive: true });
  }

  get moving() {
    return this.live;
  }

  stop = () => {
    this.live = false;
    this.jump = null;
  };

  private onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.defaultPrevented || this.reduced() || document.querySelector('dialog[open]')) return;
    const notch = e.deltaMode !== 0 || Math.abs((e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0) % 120 === 0;
    if (!notch || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return this.stop();
    const inner = (e.target as Element | null)?.closest?.('textarea');
    if (inner && inner.scrollHeight > inner.clientHeight) return;
    e.preventDefault();
    if (!this.live || this.jump) {
      this.at = this.to = window.scrollY;
      this.jump = null;
      this.live = true;
    }
    const d = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
    this.to = clamp(this.to + d, 0, this.max());
    this.wake();
  };

  /** in-page links travel through the page instead of cutting to the target */
  private onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || this.reduced()) return;
    const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
    const id = a?.getAttribute('href')?.slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    const y = id === 'top' ? 0 : el.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
    this.go(y);
    history.pushState(null, '', `#${id}`);
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  };

  go(y: number) {
    const to = clamp(y, 0, this.max());
    if (this.reduced()) return window.scrollTo({ top: to, behavior: 'instant' });
    const from = window.scrollY;
    this.jump = { from, to, t: 0, ms: clamp(700 + Math.abs(to - from) * 0.16, 800, 2100) };
    this.live = true;
    this.wake();
  }

  /** called first in every frame; true while it still moves the page */
  step(dt: number): boolean {
    if (!this.live) return false;
    if (this.jump) {
      const j = this.jump;
      j.t = Math.min(1, j.t + (dt * 1000) / j.ms);
      const e = j.t < 0.5 ? 4 * j.t ** 3 : 1 - (-2 * j.t + 2) ** 3 / 2;
      this.at = j.from + (j.to - j.from) * e;
      window.scrollTo({ top: this.at, behavior: 'instant' });
      if (j.t >= 1) this.stop();
      return this.live;
    }
    // something else moved the page (find in page, focus): follow it
    if (Math.abs(window.scrollY - this.at) > 3) this.stop();
    if (!this.live) return false;
    this.at += (this.to - this.at) * (1 - Math.exp(-dt * 8.5));
    if (Math.abs(this.to - this.at) < 0.4) {
      this.at = this.to;
      this.live = false;
    }
    window.scrollTo({ top: this.at, behavior: 'instant' });
    return this.live;
  }
}

export const smoother = new Smoother();
