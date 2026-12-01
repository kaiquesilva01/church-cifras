// Simulação do motor e da luz com arrastes da roda, para os testes. Não é importada pelo app.
import type { Pattern } from '../pattern';
import { createBeatScheduler, flashLevel, LOOKAHEAD_SEC, tempoNow, type Anchor } from '../beats';

export type FlashSimMode = 'random' | 'cross180' | 'sixteenth';

export interface FlashSimResult {
  /** Pior taxa de inícios de piscada: 4 inícios em `span` s dão 4 / span por segundo. */
  worstRate: number;
  /** Quantas janelas de 4 inícios cabem em menos de 1 s (a amostragem tolera 1 passo). */
  violations: number;
  /** Piscadas cuja luz não corresponde a um clique agendado (deve ser 0). */
  noClick: number;
}

/** Passo de amostragem da luz (s): o mesmo do revisor. */
export const SAMPLE_STEP_SEC = 0.002;
const TICK_SEC = 0.025;
const RUN_SEC = 12;
const DENOMINATORS = [2, 4, 8, 16] as const;

function pattern(bpm: number, numerator: number, denominator: number): Pattern {
  return {
    bpm,
    numerator,
    denominator,
    accents: Array.from({ length: numerator }, (_, i) => (i === 0 ? 3 : 1)),
    subdivision: 'quarter',
  } as Pattern;
}

/** Gerador determinístico (LCG): a mesma semente dá sempre a mesma simulação. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function pick<T>(items: readonly T[], rnd: () => number): T {
  const item = items[Math.floor(rnd() * items.length)];
  if (item === undefined) throw new Error('lista vazia');
  return item;
}

function runOnce(rnd: () => number, mode: FlashSimMode): FlashSimResult {
  const denominator = mode === 'sixteenth' ? 16 : pick(DENOMINATORS, rnd);
  const numerator = mode === 'cross180' ? 4 : 1 + Math.floor(rnd() * 8);
  const startBpm = mode === 'cross180' ? 170 : 40 + Math.floor(rnd() * 200);
  const scheduler = createBeatScheduler(0.05, pattern(startBpm, numerator, denominator));
  let anchor: Anchor = scheduler.anchor();
  const scheduled: number[] = [];
  const onsets: number[] = [];
  let prevLevel = 0;
  let noClick = 0;
  let nextTick = 0;
  let nextDrag = 0.3 + rnd() * 0.3;
  for (let t = 0; t < RUN_SEC; t += SAMPLE_STEP_SEC) {
    if (t >= nextTick) {
      for (const tempo of scheduler.takeUntil(t + LOOKAHEAD_SEC, t)) scheduled.push(tempo.time);
      nextTick += TICK_SEC;
    }
    if (t >= nextDrag) {
      const current = scheduler.anchor().pattern;
      const drift = Math.round((rnd() - 0.5) * 60);
      let bpm = Math.max(40, Math.min(240, current.bpm + drift));
      let n2 = current.numerator;
      let d2 = current.denominator;
      if (mode === 'cross180') bpm = 175 + Math.round(rnd() * 10);
      if (mode === 'random') {
        const roll = rnd();
        if (roll < 0.1) n2 = 1 + Math.floor(rnd() * 8);
        if (roll > 0.95) d2 = pick(DENOMINATORS, rnd);
      }
      anchor = scheduler.retime(pattern(bpm, n2, d2));
      nextDrag = t + (rnd() < 0.7 ? 0.016 : 0.3 + rnd() * 2);
    }
    const level = flashLevel(anchor, t);
    if (level > prevLevel + 0.2) {
      onsets.push(t);
      const tempo = tempoNow(anchor, t);
      if (tempo && !scheduled.some((s) => Math.abs(s - tempo.time) < 1e-6)) noClick += 1;
    }
    prevLevel = level;
  }
  let worstRate = 0;
  let violations = 0;
  for (let i = 0; i + 3 < onsets.length; i += 1) {
    const start = onsets[i];
    const end = onsets[i + 3];
    if (start === undefined || end === undefined) continue;
    const span = end - start;
    if (span < 1 - 2 * SAMPLE_STEP_SEC) {
      violations += 1;
      worstRate = Math.max(worstRate, 4 / span);
    }
  }
  return { worstRate, violations, noClick };
}

/** Roda `runs` simulações com a semente dada e devolve o pior caso somado. */
export function simulateFlashes(mode: FlashSimMode, runs: number, seed = 12345): FlashSimResult {
  const rnd = seeded(seed);
  const total: FlashSimResult = { worstRate: 0, violations: 0, noClick: 0 };
  for (let run = 0; run < runs; run += 1) {
    const out = runOnce(rnd, mode);
    total.worstRate = Math.max(total.worstRate, out.worstRate);
    total.violations += out.violations;
    total.noClick += out.noClick;
  }
  return total;
}
