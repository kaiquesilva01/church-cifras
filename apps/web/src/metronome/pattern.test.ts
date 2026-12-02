// apps/web/src/metronome/pattern.test.ts
import { describe, expect, it } from 'vitest';
import {
  BPM_MAX,
  BPM_MIN,
  clampBpm,
  cycleAccent,
  defaultAccents,
  isDenominator,
  resizeAccents,
  subdivisionSteps,
  tempoMarking,
} from './pattern';

describe('pattern', () => {
  it('clamps the manual BPM to 40 to 240 as an integer', () => {
    expect(BPM_MIN).toBe(40);
    expect(BPM_MAX).toBe(240);
    expect(clampBpm(12.6)).toBe(40);
    expect(clampBpm(100.4)).toBe(100);
    expect(clampBpm(999)).toBe(240);
    expect(clampBpm(Number.NaN)).toBe(100);
  });

  it('names the tempo with the reference ranges', () => {
    expect(tempoMarking(59)).toBe('Largo');
    expect(tempoMarking(60)).toBe('Adagio');
    expect(tempoMarking(75)).toBe('Adagio');
    expect(tempoMarking(76)).toBe('Andante');
    expect(tempoMarking(107)).toBe('Andante');
    expect(tempoMarking(108)).toBe('Moderato');
    expect(tempoMarking(119)).toBe('Moderato');
    expect(tempoMarking(120)).toBe('Allegro');
    expect(tempoMarking(155)).toBe('Allegro');
    expect(tempoMarking(156)).toBe('Vivace');
    expect(tempoMarking(175)).toBe('Vivace');
    expect(tempoMarking(176)).toBe('Presto');
  });

  it('starts with a strong first block and normal blocks after it', () => {
    expect(defaultAccents(4)).toEqual([3, 1, 1, 1]);
    expect(defaultAccents(1)).toEqual([3]);
  });

  it('cycles a block forte, medio, normal, mudo and back to forte', () => {
    expect(cycleAccent(3)).toBe(2);
    expect(cycleAccent(2)).toBe(1);
    expect(cycleAccent(1)).toBe(0);
    expect(cycleAccent(0)).toBe(3);
  });

  it('keeps the blocks that exist when the meter changes and adds normal ones', () => {
    expect(resizeAccents([3, 2, 0, 1], 2)).toEqual([3, 2]);
    expect(resizeAccents([3, 1], 4)).toEqual([3, 1, 1, 1]);
  });

  it('accepts only the four denominators', () => {
    expect([2, 4, 8, 16].every(isDenominator)).toBe(true);
    expect(isDenominator(3)).toBe(false);
    expect(isDenominator(32)).toBe(false);
  });

  it('lists the six subdivisions with their offsets inside one tempo', () => {
    expect(subdivisionSteps('quarter')).toEqual([{ offset: 0, main: true }]);
    expect(subdivisionSteps('triplet')).toHaveLength(3);
    expect(subdivisionSteps('offbeat')).toEqual([{ offset: 0.5, main: false }]);
    expect(subdivisionSteps('dotted')[1]).toEqual({ offset: 0.75, main: false });
  });
});
