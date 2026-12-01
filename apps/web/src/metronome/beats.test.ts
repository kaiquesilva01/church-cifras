import { describe, expect, it } from 'vitest';
import type { Pattern } from './pattern';
import {
  beatInfo,
  beatIndexAt,
  beatPeriod,
  beatTime,
  createBeatScheduler,
  flashLevel,
  flashPlan,
  MAX_FLASHES_PER_SEC,
  tempoAt,
  tempoIndexAt,
  tempoPeriod,
  type Anchor,
} from './beats';

const P = (over: Partial<Pattern> = {}): Pattern => ({
  bpm: 120,
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1],
  subdivision: 'quarter',
  ...over,
});

describe('tempo period', () => {
  it('counts quarter notes: 4/4 at 120 is 0.5 s, 6/8 at 120 is 0.25 s per tempo', () => {
    expect(tempoPeriod(120, 4)).toBeCloseTo(0.5);
    expect(tempoPeriod(120, 8)).toBeCloseTo(0.25);
    expect(tempoPeriod(120, 2)).toBeCloseTo(1);
  });
});

describe('tempoAt', () => {
  it('gives the accent of the block, wrapping by the meter', () => {
    const anchor: Anchor = { start: 0, pattern: P({ numerator: 3, accents: [3, 1, 2] }) };
    expect(tempoAt(anchor, 0).accent).toBe(3);
    expect(tempoAt(anchor, 2).accent).toBe(2);
    expect(tempoAt(anchor, 3).accent).toBe(3);
    expect(tempoAt(anchor, 3).bar).toBe(1);
    expect(tempoAt(anchor, 4).beatInBar).toBe(1);
  });
});

describe('flashPlan (3 flashes per second at most)', () => {
  it('flashes every tempo while the tempo rate is at most 3 per second', () => {
    expect(flashPlan(120, 4, 4)).toEqual({ everyTempo: true, barEvery: 1 });
    expect(flashPlan(180, 4, 4)).toEqual({ everyTempo: true, barEvery: 1 });
  });

  it('above 180 BPM in 4/4 only the tempo 1 flashes', () => {
    expect(flashPlan(181, 4, 4).everyTempo).toBe(false);
    expect(flashPlan(200, 4, 4)).toEqual({ everyTempo: false, barEvery: 1 });
  });

  it('skips bars when even the bar rate is above 3 per second', () => {
    // 240 BPM, 1/4: a bar lasts 0.25 s (4 per second); flashes every 2nd bar (2 per second)
    expect(flashPlan(240, 1, 4)).toEqual({ everyTempo: false, barEvery: 2 });
  });

  it('never flashes more than 3 times per second for any meter or tempo', () => {
    for (const denominator of [2, 4, 8, 16] as const) {
      for (let numerator = 1; numerator <= 16; numerator += 1) {
        for (let bpm = 40; bpm <= 240; bpm += 1) {
          const plan = flashPlan(bpm, numerator, denominator);
          const tempoRate = (bpm / 60) * (denominator / 4);
          const rate = plan.everyTempo ? tempoRate : tempoRate / numerator / plan.barEvery;
          expect(rate).toBeLessThanOrEqual(MAX_FLASHES_PER_SEC + 1e-9);
        }
      }
    }
  });
});

describe('flashLevel', () => {
  it('peaks on the strong tempo 1 and falls over 120 ms', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(flashLevel(anchor, 0)).toBeCloseTo(1);
    expect(flashLevel(anchor, 0.06)).toBeCloseTo(0.5);
    expect(flashLevel(anchor, 0.2)).toBe(0);
  });

  it('a normal tempo peaks at half strength', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(flashLevel(anchor, 0.5)).toBeCloseTo(0.5);
  });

  it('is zero before the start and on a tempo that does not flash', () => {
    const anchor: Anchor = { start: 1, pattern: P({ bpm: 200 }) };
    expect(flashLevel(anchor, 0.5)).toBe(0);
    // 200 BPM in 4/4: only tempo 1 (bar 0, bar 1, ...) flashes; tempo 2 at 1.3 s does not
    expect(flashLevel(anchor, 1 + 0.3 + 0.01)).toBe(0);
  });
});

describe('tempoIndexAt', () => {
  it('returns -1 before the start and the tempo index after it', () => {
    const anchor: Anchor = { start: 1, pattern: P() };
    expect(tempoIndexAt(anchor, 0.5)).toBe(-1);
    expect(tempoIndexAt(anchor, 1.6)).toBe(1);
  });
});

describe('createBeatScheduler', () => {
  it('hands out tempos in order before the horizon, skipping the ones before notBefore', () => {
    const scheduler = createBeatScheduler(0, P());
    expect(scheduler.takeUntil(1.1).map((t) => t.index)).toEqual([0, 1, 2]);
    expect(scheduler.takeUntil(1.1)).toEqual([]);
    // a late tick (tab woken up) does not replay the past
    const late = createBeatScheduler(0, P());
    expect(late.takeUntil(1.1, 1.0).map((t) => t.index)).toEqual([2]);
  });

  it('retime at the same meter keeps the next tempo at the same instant', () => {
    const scheduler = createBeatScheduler(0, P());
    scheduler.takeUntil(0.6); // tempos 0 and 1 (0.0 and 0.5) are out
    const before = tempoAt(scheduler.anchor(), 2).time; // 1.0
    scheduler.retime(P({ bpm: 60 })); // period 1 s from now on
    expect(tempoAt(scheduler.anchor(), 2).time).toBeCloseTo(before);
    expect(tempoAt(scheduler.anchor(), 3).time).toBeCloseTo(before + 1);
  });

  it('retime to another meter restarts on tempo 1 at the next instant', () => {
    const scheduler = createBeatScheduler(0, P());
    scheduler.takeUntil(0.6);
    const nextInstant = tempoAt(scheduler.anchor(), 2).time;
    const anchor = scheduler.retime(P({ numerator: 3, accents: [3, 1, 1] }));
    expect(anchor.start).toBeCloseTo(nextInstant);
    expect(scheduler.takeUntil(nextInstant + 0.01)[0]?.index).toBe(0);
  });
});

describe('compatibilidade com o motor atual (remover na G3)', () => {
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

  it('never flashes more than 3 times per second (legacy scheduler)', () => {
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

  it('lights strong on tempo 1 and weak after, decaying in 120 ms (legacy)', () => {
    expect(flashLevel(0, 120, 0)).toBeCloseTo(1);
    expect(flashLevel(0, 120, 0.5)).toBeCloseTo(0.5);
    expect(flashLevel(0, 120, 0.06)).toBeCloseTo(0.5);
    expect(flashLevel(0, 120, 0.56)).toBeCloseTo(0.25);
    expect(flashLevel(0, 120, 0.12)).toBe(0);
    expect(flashLevel(0, 120, -1)).toBe(0);
  });

  it('drops beats already in the past but keeps counting them (legacy)', () => {
    const scheduler = createBeatScheduler(0, 120);
    expect(scheduler.takeUntil(1.12, 1).map((b) => b.index)).toEqual([2]);
    expect(scheduler.takeUntil(1.62, 1).map((b) => b.index)).toEqual([3]);
  });

  it('schedules each beat once, before the horizon (legacy)', () => {
    const scheduler = createBeatScheduler(0, 60);
    expect(scheduler.takeUntil(2.5).map((b) => b.index)).toEqual([0, 1, 2]);
    expect(scheduler.takeUntil(2.5)).toEqual([]);
    expect(scheduler.takeUntil(3.5).map((b) => b.index)).toEqual([3]);
  });
});
