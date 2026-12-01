/**
 * Matemática pura do metrônomo: tempos, acentos, luz e relógio. Sem Web Audio e sem React.
 * `start` e `now` estão no mesmo relógio (segundos do AudioContext).
 */
import type { Accent, Pattern } from './pattern';

/** Clique e luz são agendados com esta antecedência, no relógio do AudioContext (s). */
export const LOOKAHEAD_SEC = 0.12;
export const FLASH_DECAY_SEC = 0.12;
/** Limite de piscadas por segundo (WCAG 2.3.1), para a luz e para o tempo 1. */
export const MAX_FLASHES_PER_SEC = 3;
const STRONG_LEVEL = 1;
const OTHER_LEVEL = 0.5;

export interface Anchor {
  /** Instante (relógio do AudioContext) do tempo de índice 0. */
  start: number;
  pattern: Pattern;
}

export interface Tempo {
  index: number;
  time: number;
  bar: number;
  beatInBar: number;
  accent: Accent;
}

/** Segundos por tempo: 4/denominador semínimas, cada uma 60/bpm. */
export function tempoPeriod(bpm: number, denominator: number): number {
  return (60 / bpm) * (4 / denominator);
}

export function tempoAt(anchor: Anchor, index: number): Tempo {
  const { start, pattern } = anchor;
  const beatInBar = index % pattern.numerator;
  const accent: Accent = pattern.accents[beatInBar] ?? 1;
  return {
    index,
    time: start + index * tempoPeriod(pattern.bpm, pattern.denominator),
    bar: Math.floor(index / pattern.numerator),
    beatInBar,
    accent,
  };
}

/** Índice do tempo em andamento em `now`; -1 antes de `start`. */
export function tempoIndexAt(anchor: Anchor, now: number): number {
  if (now < anchor.start) return -1;
  const period = tempoPeriod(anchor.pattern.bpm, anchor.pattern.denominator);
  return Math.floor((now - anchor.start) / period + 1e-9);
}

export interface FlashPlan {
  everyTempo: boolean;
  /** Só com `everyTempo` falso: o tempo 1 pisca a cada `barEvery` compassos. */
  barEvery: number;
}

/**
 * Quais tempos piscam, no máximo 3 piscadas por segundo. Enquanto a taxa de tempos cabe, todo
 * tempo pisca; acima, só o tempo 1, a cada `k` compassos quando nem o compasso cabe.
 */
export function flashPlan(bpm: number, numerator: number, denominator: number): FlashPlan {
  const tempoRate = (bpm / 60) * (denominator / 4);
  if (tempoRate <= MAX_FLASHES_PER_SEC) return { everyTempo: true, barEvery: 1 };
  const barRate = tempoRate / numerator;
  return {
    everyTempo: false,
    barEvery: Math.max(1, Math.ceil(barRate / MAX_FLASHES_PER_SEC)),
  };
}

function anchorFlashLevel(anchor: Anchor, now: number): number {
  const index = tempoIndexAt(anchor, now);
  if (index === -1) return 0;
  const { pattern } = anchor;
  const plan = flashPlan(pattern.bpm, pattern.numerator, pattern.denominator);
  const tempo = tempoAt(anchor, index);
  const flashes = plan.everyTempo || (tempo.beatInBar === 0 && tempo.bar % plan.barEvery === 0);
  if (!flashes) return 0;
  const peak = tempo.accent === 3 ? STRONG_LEVEL : OTHER_LEVEL;
  return Math.max(0, 1 - (now - tempo.time) / FLASH_DECAY_SEC) * peak;
}

export interface TempoScheduler {
  /** Tempos ainda não agendados que começam antes de `horizon`, em ordem. Os anteriores a `notBefore` são pulados. */
  takeUntil(horizon: number, notBefore?: number): Tempo[];
  /**
   * Novo padrão a partir do próximo tempo, sem parar. Mesmo compasso: o próximo tempo mantém o
   * instante e o período muda daí em diante. Compasso diferente: o próximo tempo vira o tempo 1.
   */
  retime(pattern: Pattern): Anchor;
  anchor(): Anchor;
}

function createTempoScheduler(start: number, pattern: Pattern): TempoScheduler {
  let current: Anchor = { start, pattern };
  let next = 0;
  return {
    takeUntil(horizon, notBefore = -Infinity) {
      const out: Tempo[] = [];
      while (tempoAt(current, next).time < horizon) {
        const tempo = tempoAt(current, next);
        if (tempo.time >= notBefore) out.push(tempo);
        next += 1;
      }
      return out;
    },
    retime(pattern) {
      const old = current.pattern;
      const at = current.start + next * tempoPeriod(old.bpm, old.denominator);
      const sameMeter =
        old.numerator === pattern.numerator && old.denominator === pattern.denominator;
      if (sameMeter) {
        current = {
          start: at - next * tempoPeriod(pattern.bpm, pattern.denominator),
          pattern,
        };
      } else {
        current = { start: at, pattern };
        next = 0;
      }
      return current;
    },
    anchor: () => current,
  };
}

export function createBeatScheduler(start: number, pattern: Pattern): TempoScheduler {
  return createTempoScheduler(start, pattern);
}

export function flashLevel(anchor: Anchor, now: number): number {
  return anchorFlashLevel(anchor, now);
}
