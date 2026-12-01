import { describe, expect, it } from 'vitest';
import {
  accumulate,
  DEG_PER_BPM_STEP,
  DRUM_STEP_PX,
  wheelDeltaDeg,
  type WheelSample,
} from './jogMath';

const at = (x: number, y: number): WheelSample => ({ x, y, cx: 0, cy: 0 });

describe('jogMath', () => {
  it('keeps the step sizes of the reference', () => {
    expect(DEG_PER_BPM_STEP).toBe(4.5);
    expect(DRUM_STEP_PX).toBe(34);
  });

  it('turns the wheel with the finger on the rim (circular motion)', () => {
    // from 0 deg to 10 deg at radius 100 (rim)
    const r = 100;
    const a = at(r, 0);
    const b = at(r * Math.cos((10 * Math.PI) / 180), r * Math.sin((10 * Math.PI) / 180));
    expect(wheelDeltaDeg(a, b)).toBeCloseTo(10, 5);
  });

  it('falls back to the horizontal drag near the centre', () => {
    expect(wheelDeltaDeg(at(5, 0), at(15, 0))).toBeCloseTo(12); // dx 10 * 1.2
  });

  it('wraps the angle across 180 degrees', () => {
    const a = at(-100, 1);
    const b = at(-100, -1);
    expect(Math.abs(wheelDeltaDeg(a, b))).toBeLessThan(5);
  });

  it('accumulates degrees into whole steps and keeps the rest', () => {
    expect(accumulate(0, 9, DEG_PER_BPM_STEP)).toEqual({ steps: 2, remainder: 0 });
    const small = accumulate(0, 4, DEG_PER_BPM_STEP);
    expect(small.steps).toBe(0);
    expect(small.remainder).toBeCloseTo(4 / 4.5);
    expect(accumulate(small.remainder, 1, DEG_PER_BPM_STEP).steps).toBe(1);
    expect(accumulate(0, -9, DEG_PER_BPM_STEP).steps).toBe(-2);
  });
});
