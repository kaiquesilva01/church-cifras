import { clampBpm } from './pattern';

export const TAP_KEEP = 5;
export const TAP_RESET_MS = 2000;

/** Acrescenta um toque (ms). Mais de 2 s desde o último zera a sequência; guarda os últimos 5. */
export function addTap(taps: readonly number[], now: number): number[] {
  const last = taps[taps.length - 1];
  const fresh = last !== undefined && now - last > TAP_RESET_MS ? [] : [...taps];
  fresh.push(now);
  return fresh.slice(-TAP_KEEP);
}

/** BPM pela média dos intervalos entre os toques; null com menos de dois. */
export function tapBpm(taps: readonly number[]): number | null {
  if (taps.length < 2) return null;
  const first = taps[0] ?? 0;
  const last = taps[taps.length - 1] ?? first;
  const avgMs = (last - first) / (taps.length - 1);
  return clampBpm(60000 / avgMs);
}
