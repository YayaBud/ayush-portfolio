import { describe, expect, it } from 'vitest';
import { waterCount } from '../../simulations/floodEngine';
import { COLS, DAM, FULL, START, createValley, stepValley, waterline } from './floodScene';

describe('the flood preview', () => {
  it('fills the reservoir, tops the dam, floods the village, then drains, without inventing water', () => {
    const f = createValley();
    const w = new Float32Array(COLS);
    const street = () => (waterline(f, w), w[54]);
    const dry = street();
    expect(waterCount(f)).toBe(START);

    let t = 0;
    while (waterCount(f) < 330) stepValley(f, 2, false), t++;
    expect(street()).toBe(dry); // the dam still holds
    while (waterCount(f) < FULL && t < 400) stepValley(f, 2, false), t++;
    for (let i = 0; i < 60; i++) stepValley(f, 0, false);
    expect(t).toBeLessThan(260); // under 13 s of storm at 20 ticks a second
    expect(street()).toBeGreaterThan(dry + 4); // the street is under water
    expect(w[20]).toBeGreaterThanOrEqual(DAM.h);
    expect(f.rainedTotal - f.drainedTotal).toBe(waterCount(f));

    for (let i = 0; i < 260; i++) stepValley(f, 0, true);
    expect(street()).toBe(dry);
    expect(waterCount(f)).toBeLessThan(START);
    expect(f.rainedTotal - f.drainedTotal).toBe(waterCount(f));
  });
});
