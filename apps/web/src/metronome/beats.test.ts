import { describe, expect, it } from 'vitest';
import type { Accent, Pattern } from './pattern';
import {
  beatFlashesNow,
  beatRingsNow,
  createBeatScheduler,
  flashLevel,
  flashPlan,
  LOOKAHEAD_SEC,
  MAX_FLASHES_PER_SEC,
  tempoAt,
  tempoIndexAt,
  tempoNow,
  tempoPeriod,
  type Anchor,
} from './beats';
import { simulateFlashes } from './testing/flashSimulation';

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

describe('beatFlashesNow (o tempo da vez pisca, sem o decaimento da luz)', () => {
  it('is true for every tempo while the tempo rate fits the limit', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(beatFlashesNow(anchor, 0.1)).toBe(true);
    expect(beatFlashesNow(anchor, 0.6)).toBe(true);
  });

  it('is true only for tempo 1 above 180 BPM in 4/4', () => {
    const anchor: Anchor = { start: 0, pattern: P({ bpm: 240 }) };
    expect(beatFlashesNow(anchor, 0.05)).toBe(true);
    expect(beatFlashesNow(anchor, 0.3)).toBe(false);
  });

  it('stays true for the whole tempo, not only while the light decays', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(flashLevel(anchor, 0.3)).toBe(0);
    expect(beatFlashesNow(anchor, 0.3)).toBe(true);
  });

  it('is false before the grid starts', () => {
    expect(beatFlashesNow({ start: 1, pattern: P() }, 0.5)).toBe(false);
  });

  it('is false while the gate after the previous flash holds the tempo back', () => {
    // 120 BPM: o tempo 2 (0,5 s) cai antes do fim de 1/3 s após o último piscar em 0,45 s
    const anchor: Anchor = { start: 0, pattern: P(), lastFlash: 0.45 };
    expect(beatFlashesNow(anchor, 0.6)).toBe(false);
    expect(beatFlashesNow(anchor, 1.0)).toBe(true);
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

describe('live retime never flashes before its own grid starts', () => {
  // 60 BPM, clique 0 em 0 s; o próximo (tempo 1) cai em 1.0 s. Subir para 120 BPM muda a grade a
  // partir de 1.0 s: antes disso a luz segue a grade antiga, sem piscar em 0.55 s (grade nova).
  function retimed(): Anchor {
    const scheduler = createBeatScheduler(0, P({ bpm: 60 }));
    scheduler.takeUntil(0.6);
    return scheduler.retime(P({ bpm: 120 }));
  }

  it('does not light the new grid before the next click of the old one', () => {
    const anchor = retimed();
    expect(flashLevel(anchor, 0.55)).toBe(0);
    expect(flashLevel(anchor, 0.6)).toBe(0);
    expect(tempoIndexAt(anchor, 0.6)).toBe(0);
  });

  it('the old click that falls on the retime instant does not light before it', () => {
    // troca de compasso em 1.0 s: o tempo 1 da grade antiga cai nesse instante e não pode acender antes
    const scheduler = createBeatScheduler(0, P({ bpm: 60 }));
    scheduler.takeUntil(0.6);
    const anchor = scheduler.retime(P({ bpm: 60, numerator: 3, accents: [3, 1, 1] }));
    expect(flashLevel(anchor, 1 - 1e-10)).toBe(0);
    expect(flashLevel(anchor, 1)).toBeCloseTo(1);
  });

  it('lights the next click of the new grid from the retime instant', () => {
    const anchor = retimed();
    // tempo 1 da grade nova cai em 1.0 s, acento normal (metade da força)
    expect(flashLevel(anchor, 1.02)).toBeCloseTo(0.5 * (1 - 0.02 / 0.12));
  });

  it('tells the current tempo at each instant, from the grid that is valid then', () => {
    const anchor = retimed();
    expect(tempoNow(anchor, 0.6)?.time).toBe(0);
    expect(tempoNow(anchor, 1.02)?.index).toBe(1);
    expect(tempoNow(anchor, 1.02)?.beatInBar).toBe(1);
  });

  it('successive drags flash only on clicks that are really scheduled', () => {
    const bpms = [60, 120, 90, 200, 50, 180, 75, 240, 40, 130, 100];
    const step = 0.07; // menor que o lookahead: arrastes mais rápidos que o agendamento
    const scheduler = createBeatScheduler(0, P({ bpm: 60 }));
    const scheduled = new Set<string>();
    const key = (time: number) => time.toFixed(6);
    const segments: { anchor: Anchor; from: number; to: number }[] = [];

    bpms.forEach((bpm, k) => {
      const at = k * step;
      for (const tempo of scheduler.takeUntil(at + LOOKAHEAD_SEC, at)) {
        scheduled.add(key(tempo.time));
      }
      const pattern = k === 5 ? P({ bpm, numerator: 3, accents: [3, 1, 1] }) : P({ bpm });
      segments.push({ anchor: scheduler.retime(pattern), from: at, to: at + step });
    });
    for (const tempo of scheduler.takeUntil(bpms.length * step + 1, 0)) {
      scheduled.add(key(tempo.time));
    }

    let flashes = 0;
    for (const { anchor, from, to } of segments) {
      for (let t = from; t < to; t += 0.002) {
        const tempo = tempoNow(anchor, t);
        if (tempo === null || flashLevel(anchor, t) === 0) continue;
        flashes += 1;
        expect(scheduled.has(key(tempo.time))).toBe(true);
      }
    }
    expect(flashes).toBeGreaterThan(0);
  });
});

describe('a grid change never puts 4 flashes in less than 1 s (WCAG 2.3.1)', () => {
  // Simulação do revisor: ticks de 25 ms, lookahead 0,12 s, arrastes a cada 16 ms, luz amostrada a cada 2 ms.
  it('4/4 crossing 180 BPM', () => {
    const result = simulateFlashes('cross180', 150);
    expect(result.violations).toBe(0);
    expect(result.noClick).toBe(0);
  });

  it('1/16 with the BPM varying', () => {
    const result = simulateFlashes('sixteenth', 150);
    expect(result.violations).toBe(0);
    expect(result.noClick).toBe(0);
  });

  it('random meters, denominators and tempos', () => {
    const result = simulateFlashes('random', 300);
    expect(result.violations).toBe(0);
    expect(result.noClick).toBe(0);
  });
});

describe('retime at the exact 3-flashes-per-second limit keeps every legitimate flash', () => {
  // 180 BPM em 4/4: o tempo seguinte cai a 1/3 s do último piscar; o arredondamento em ponto
  // flutuante não pode apagar a luz de um tempo legítimo.
  it('editing the pattern without changing the BPM never darkens the next tempo', () => {
    let dark = 0;
    for (let i = 0; i < 400; i += 1) {
      const start = i * 0.00137;
      const scheduler = createBeatScheduler(start, P({ bpm: 180 }));
      const now = start + 0.9 + i * 0.00091;
      scheduler.takeUntil(now + LOOKAHEAD_SEC, now);
      const anchor = scheduler.retime(P({ bpm: 180, accents: [3, 1, 1, 2] }));
      const beats = scheduler.takeUntil(now + 1, now);
      for (const beat of beats.slice(0, 3)) {
        if (flashLevel(anchor, beat.time + 0.001) <= 0) dark += 1;
      }
    }
    expect(dark).toBe(0);
  });
});

describe('retime does not stack shadow links at the same instant', () => {
  it('60 Hz drags at 40 BPM keep the chain short', () => {
    const scheduler = createBeatScheduler(0, P({ bpm: 40 }));
    let anchor: Anchor = scheduler.anchor();
    for (let t = 0; t < 1; t += 0.016) {
      scheduler.takeUntil(t + LOOKAHEAD_SEC, t);
      anchor = scheduler.retime(P({ bpm: 40 + Math.round(t * 10) }));
    }
    let links = 0;
    for (let grid: Anchor | undefined = anchor; grid !== undefined; grid = grid.prev) links += 1;
    expect(links).toBeLessThanOrEqual(2);
  });
});

describe('beatRingsNow (anel: mesmo plano de flashPlan, sem chave nem portão)', () => {
  const grid = (
    bpm: number,
    numerator: Pattern['numerator'],
    denominator: Pattern['denominator'],
    accents?: Accent[],
  ): Anchor => ({
    start: 0,
    pattern: P({
      bpm,
      numerator,
      denominator,
      accents: accents ?? [3, 1, 1, 1],
    }),
  });

  it('4/4 at 240 BPM: only tempo 1 of each bar rings (4 tempos per second, above the limit)', () => {
    const anchor = grid(240, 4, 4);
    expect(beatRingsNow(anchor, 0.01)).toBe(true);
    expect(beatRingsNow(anchor, 0.26)).toBe(false);
    expect(beatRingsNow(anchor, 0.51)).toBe(false);
    expect(beatRingsNow(anchor, 0.76)).toBe(false);
    expect(beatRingsNow(anchor, 1.01)).toBe(true);
  });

  it('4/4 at 100 BPM: every tempo rings (below the limit)', () => {
    const anchor = grid(100, 4, 4);
    expect(beatRingsNow(anchor, 0.01)).toBe(true);
    expect(beatRingsNow(anchor, 0.61)).toBe(true);
    expect(beatRingsNow(anchor, 1.21)).toBe(true);
    expect(beatRingsNow(anchor, 1.81)).toBe(true);
  });

  it('/16 at 240 BPM: tempo 1 rings only in every other bar (16 tempos per second)', () => {
    const anchor = grid(240, 4, 16);
    expect(beatRingsNow(anchor, 0.01)).toBe(true);
    expect(beatRingsNow(anchor, 0.07)).toBe(false);
    expect(beatRingsNow(anchor, 0.26)).toBe(false);
    expect(beatRingsNow(anchor, 0.51)).toBe(true);
  });

  it('rings a muted tempo (accent 0) when it is due', () => {
    expect(beatRingsNow(grid(120, 4, 4, [0, 1, 1, 1]), 0.01)).toBe(true);
  });

  it('does not ring before the first grid starts', () => {
    expect(beatRingsNow({ start: 5, pattern: P() }, 1)).toBe(false);
  });
});
