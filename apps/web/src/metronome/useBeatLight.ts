import { useEffect, type RefObject } from 'react';
import { BEATS_PER_BAR, beatIndexAt, flashLevel } from './beats';

export interface UseBeatLightOptions {
  active: boolean;
  start: number | null;
  bpm: number;
  /** Relógio do AudioContext, no mesmo eixo de `start`. */
  now: () => number;
  light: RefObject<HTMLElement | null>;
  /** Opcional: a Banda não mostra o "1 2 3 4" (só a luz). */
  beats?: RefObject<HTMLElement | null>;
}

/**
 * Atualiza a luz e o tempo atual a cada quadro, direto no DOM. Sem estado do React:
 * a 60 fps não há re-render.
 */
export function useBeatLight({ active, start, bpm, now, light, beats }: UseBeatLightOptions): void {
  useEffect(() => {
    if (!active || start === null) return;
    const lightEl = light.current;
    const beatsEl = beats?.current ?? null;
    let frame = 0;

    const paint = () => {
      const t = now();
      if (lightEl) lightEl.style.opacity = String(flashLevel(start, bpm, t));
      if (beatsEl) {
        const index = Math.max(0, beatIndexAt(start, bpm, t));
        beatsEl.dataset.beat = String(index % BEATS_PER_BAR);
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);

    return () => {
      cancelAnimationFrame(frame);
      // Sem valor inline: volta ao repouso do CSS (.met-light a .35; .metronome-light a 0).
      if (lightEl) lightEl.style.opacity = '';
      if (beatsEl) delete beatsEl.dataset.beat;
    };
  }, [active, start, bpm, now, light, beats]);
}
