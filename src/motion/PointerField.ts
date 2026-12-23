// A damped local lens. Position lags the pointer slightly; strength rises and falls with a time constant,
// so entering and leaving are continuous and frame-rate independent. Nothing chases the cursor.

export class PointerField {
  x = 0;
  y = 0;
  amt = 0;
  private seeded = false;

  /** target: element-local px, or null when the pointer is away */
  update(dt: number, target: { x: number; y: number } | null) {
    if (target) {
      if (!this.seeded || this.amt < 0.02) {
        this.x = target.x;
        this.y = target.y;
        this.seeded = true;
      } else {
        const k = 1 - Math.exp(-dt * 22);
        this.x += (target.x - this.x) * k;
        this.y += (target.y - this.y) * k;
      }
      this.amt += (1 - this.amt) * (1 - Math.exp(-dt * 9));
    } else {
      this.amt += (0 - this.amt) * (1 - Math.exp(-dt * 6));
      if (this.amt < 0.004) this.amt = 0;
    }
    return this.amt > 0;
  }
}
