import { BPM_MAX, BPM_MIN, isValidBpm } from '@cifras/chords';

export const BPM_RANGE_MESSAGE = 'Use um valor de 40 a 220.';

const DEFAULT_BPM = 120;

export type BpmParse = { ok: true; value: number } | { ok: false; message: string };

/** Lê o texto do campo BPM: só inteiro de 40 a 220 é aceito. */
export function parseBpmInput(text: string): BpmParse {
  const trimmed = text.trim();
  if (/^\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    if (isValidBpm(value)) return { ok: true, value };
  }
  return { ok: false, message: BPM_RANGE_MESSAGE };
}

/** Soma `delta` ao valor do campo, limitado a 40..220. Campo vazio ou inválido parte de `fallback`. */
export function stepBpm(text: string, delta: number, fallback = DEFAULT_BPM): number {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Number(trimmed) + delta));
}
