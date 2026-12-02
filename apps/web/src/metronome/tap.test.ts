import { describe, expect, it } from 'vitest';
import { addTap, tapBpm, TAP_KEEP, TAP_RESET_MS } from './tap';

describe('tap tempo', () => {
  it('keeps the last five taps and resets after a pause of more than 2 s', () => {
    expect(TAP_KEEP).toBe(5);
    expect(TAP_RESET_MS).toBe(2000);
    let taps: number[] = [];
    for (const t of [0, 500, 1000, 1500, 2000, 2500]) taps = addTap(taps, t);
    expect(taps).toEqual([500, 1000, 1500, 2000, 2500]);
    expect(addTap(taps, 5000)).toEqual([5000]);
  });

  it('gives the BPM by the average interval of the taps', () => {
    expect(tapBpm([0, 500, 1000])).toBe(120);
    expect(tapBpm([0, 500, 1000, 1400])).toBe(Math.round(60000 / ((1400 - 0) / 3)));
  });

  it('needs two taps and clamps to 40 to 240', () => {
    expect(tapBpm([0])).toBeNull();
    expect(tapBpm([0, 100])).toBe(240);
    expect(tapBpm([0, 2000])).toBe(40);
  });
});
