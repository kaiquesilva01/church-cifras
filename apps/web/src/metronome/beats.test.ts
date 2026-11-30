import { describe, expect, it } from 'vitest';
import {
  beatInfo,
  beatIndexAt,
  beatPeriod,
  beatTime,
  createBeatScheduler,
  flashLevel,
} from './beats';

describe('beats', () => {
  it('period and time', () => {
    expect(beatPeriod(120)).toBe(0.5);
    expect(beatTime(10, 120, 3)).toBe(11.5);
  });

  it('accents tempo 1 only', () => {
    const accents = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => beatInfo(0, 120, i).accent);
    expect(accents).toEqual([true, false, false, false, true, false, false, false, true]);
  });

  it('flashes on every beat up to 180 and on even beats above', () => {
    expect([1, 2, 3].map((i) => beatInfo(0, 180, i).flashes)).toEqual([true, true, true]);
    expect([0, 1, 2, 3].map((i) => beatInfo(0, 181, i).flashes)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('never flashes more than 3 times per second', () => {
    for (let bpm = 40; bpm <= 220; bpm++) {
      const flashes = createBeatScheduler(0, bpm)
        .takeUntil(60)
        .filter((b) => b.flashes).length;
      expect(flashes / 60).toBeLessThanOrEqual(3);
    }
  });

  it('finds the beat in progress', () => {
    expect(beatIndexAt(1, 120, 0.9)).toBe(-1);
    expect(beatIndexAt(1, 120, 1)).toBe(0);
    expect(beatIndexAt(1, 120, 1.5)).toBe(1);
  });

  it('lights strong on tempo 1 and weak after, decaying in 120 ms', () => {
    expect(flashLevel(0, 120, 0)).toBeCloseTo(1);
    expect(flashLevel(0, 120, 0.5)).toBeCloseTo(0.5);
    expect(flashLevel(0, 120, 0.06)).toBeCloseTo(0.5);
    expect(flashLevel(0, 120, 0.56)).toBeCloseTo(0.25);
    expect(flashLevel(0, 120, 0.12)).toBe(0);
    expect(flashLevel(0, 120, -1)).toBe(0);
  });

  it('drops beats already in the past but keeps counting them', () => {
    const scheduler = createBeatScheduler(0, 120);
    // Tick atrasado: no instante 1 s, os tempos 0 e 0.5 já passaram e não saem.
    expect(scheduler.takeUntil(1.12, 1).map((b) => b.index)).toEqual([2]);
    expect(scheduler.takeUntil(1.62, 1).map((b) => b.index)).toEqual([3]);
  });

  it('schedules each beat once, before the horizon', () => {
    const scheduler = createBeatScheduler(0, 60);
    expect(scheduler.takeUntil(2.5).map((b) => b.index)).toEqual([0, 1, 2]);
    expect(scheduler.takeUntil(2.5)).toEqual([]);
    expect(scheduler.takeUntil(3.5).map((b) => b.index)).toEqual([3]);
  });
});
