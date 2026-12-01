import { useEffect, type RefObject } from 'react';
import { type Anchor, flashLevel, tempoIndexAt } from './beats';

export interface UseBeatLightOptions {
  anchor: Anchor | null;
  /** Tocando (a luz só anda com o clique ligado). */
  active: boolean;
  /** Piscar: "Piscar no tempo" ligado e sem reduzir movimento. Desligado, a luz fica em repouso. */
  enabled: boolean;
  /** Relógio do AudioContext, no mesmo eixo de `anchor.start`. */
  now: () => number;
  light: RefObject<HTMLElement | null>;
  /** Opcional: recebe `data-beat` (tempo no compasso) e, com `markChildren`, `data-current` no filho atual. Não pisca. */
  beats?: RefObject<HTMLElement | null>;
  markChildren?: boolean;
}

/**
 * Atualiza a luz e os marcadores a cada quadro, direto no DOM (sem re-render a 60 fps).
 * A luz pisca só com `enabled`; os marcadores andam sempre que está tocando.
 */
export function useBeatLight({
  anchor,
  active,
  enabled,
  now,
  light,
  beats,
  markChildren,
}: UseBeatLightOptions): void {
  useEffect(() => {
    if (!active || anchor === null) return;
    const lightEl = light.current;
    const beatsEl = beats?.current ?? null;
    let frame = 0;

    const paint = () => {
      const t = now();
      if (lightEl && enabled) lightEl.style.opacity = String(flashLevel(anchor, t));
      const index = tempoIndexAt(anchor, t);
      if (beatsEl && index >= 0) {
        const beatInBar = index % anchor.pattern.numerator;
        beatsEl.dataset.beat = String(beatInBar);
        if (markChildren) {
          Array.from(beatsEl.children).forEach((child, i) => {
            if (i === beatInBar) child.setAttribute('data-current', 'true');
            else child.removeAttribute('data-current');
          });
        }
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);

    return () => {
      cancelAnimationFrame(frame);
      // Sem valor inline: volta ao repouso do CSS (.met-light a .35; .metronome-light a 0).
      if (lightEl) lightEl.style.opacity = '';
      if (beatsEl) {
        delete beatsEl.dataset.beat;
        Array.from(beatsEl.children).forEach((child) => child.removeAttribute('data-current'));
      }
    };
  }, [active, anchor, enabled, now, light, beats, markChildren]);
}
