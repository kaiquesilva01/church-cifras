/**
 * Matemática pura do metrônomo: tempos, acento e luz. Sem Web Audio e sem React.
 * `start` e `now` estão no mesmo relógio (segundos do AudioContext).
 */

export const BEATS_PER_BAR = 4;
export const LOOKAHEAD_SEC = 0.12;
/** Acima deste andamento a luz pisca só nos tempos pares (no máximo 3 piscadas por segundo). */
export const HALF_TIME_ABOVE_BPM = 180;
export const FLASH_DECAY_SEC = 0.12;
export const STRONG_LEVEL = 1;
export const WEAK_LEVEL = 0.5;

export interface Beat {
  index: number;
  time: number;
  accent: boolean;
  flashes: boolean;
}

export function beatPeriod(bpm: number): number {
  return 60 / bpm;
}

export function beatTime(start: number, bpm: number, index: number): number {
  return start + index * beatPeriod(bpm);
}

export function beatInfo(start: number, bpm: number, index: number): Beat {
  const flashes = bpm > HALF_TIME_ABOVE_BPM ? index % 2 === 0 : true;
  return {
    index,
    time: beatTime(start, bpm, index),
    accent: index % BEATS_PER_BAR === 0,
    flashes,
  };
}

/** Índice do tempo em andamento em `now`; -1 antes de `start`. */
export function beatIndexAt(start: number, bpm: number, now: number): number {
  if (now < start) return -1;
  return Math.floor((now - start) / beatPeriod(bpm) + 1e-9);
}

/** Intensidade da luz (0 a 1) em `now`: pico no tempo, queda linear em 120 ms. */
export function flashLevel(start: number, bpm: number, now: number): number {
  const index = beatIndexAt(start, bpm, now);
  if (index === -1) return 0;
  const beat = beatInfo(start, bpm, index);
  if (!beat.flashes) return 0;
  const peak = beat.accent ? STRONG_LEVEL : WEAK_LEVEL;
  return Math.max(0, 1 - (now - beat.time) / FLASH_DECAY_SEC) * peak;
}

export function createBeatScheduler(start: number, bpm: number) {
  let next = 0;
  return {
    /**
     * Devolve os tempos ainda não agendados que começam antes de `horizon`, em ordem.
     * Tempos anteriores a `notBefore` (já passados, por travada) são contados mas não saem:
     * tocar um clique no passado geraria uma rajada.
     */
    takeUntil(horizon: number, notBefore = -Infinity): Beat[] {
      const out: Beat[] = [];
      while (beatTime(start, bpm, next) < horizon) {
        if (beatTime(start, bpm, next) >= notBefore) out.push(beatInfo(start, bpm, next));
        next += 1;
      }
      return out;
    },
  };
}

export type BeatScheduler = ReturnType<typeof createBeatScheduler>;
