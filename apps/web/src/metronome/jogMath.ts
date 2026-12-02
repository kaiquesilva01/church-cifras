/** Geometria da roda giratória e do tambor do compasso. Sem DOM. */

export const DEG_PER_BPM_STEP = 4.5;
export const DRUM_STEP_PX = 34;
const RIM_RADIUS_PX = 28;
const RIM_MAX_DELTA_DEG = 45;
const DRAG_X_FACTOR = 1.2;

/** Posição do dedo e centro da roda, no mesmo referencial (px da janela). */
export interface WheelSample {
  x: number;
  y: number;
  cx: number;
  cy: number;
}

export function angleOf(sample: WheelSample): number {
  return (Math.atan2(sample.y - sample.cy, sample.x - sample.cx) * 180) / Math.PI;
}

export function radiusOf(sample: WheelSample): number {
  return Math.hypot(sample.x - sample.cx, sample.y - sample.cy);
}

/**
 * Graus que a roda gira entre duas posições do dedo. Na borda, gira pelo círculo; perto do centro,
 * gira pelo arraste horizontal (como a referência).
 */
export function wheelDeltaDeg(prev: WheelSample, next: WheelSample): number {
  let diff = angleOf(next) - angleOf(prev);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  const dx = next.x - prev.x;
  const onRim = radiusOf(next) > RIM_RADIUS_PX && Math.abs(diff) < RIM_MAX_DELTA_DEG;
  return onRim ? diff : dx * DRAG_X_FACTOR;
}

/** Acumula um deslocamento em passos inteiros de `unit`; o resto segue para o próximo movimento. */
export function accumulate(
  remainder: number,
  delta: number,
  unit: number,
): { steps: number; remainder: number } {
  const total = remainder + delta / unit;
  const steps = Math.trunc(total);
  return { steps, remainder: total - steps };
}
