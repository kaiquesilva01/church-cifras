import { useEffect, type RefObject } from 'react';
import { type Anchor, beatFlashesNow, beatRingsNow, flashLevel, tempoNow } from './beats';

export interface UseBeatLightOptions {
  anchor: Anchor | null;
  /** Tocando (a luz só anda com o clique ligado). */
  active: boolean;
  /** Piscar: "Piscar os blocos na batida" ligado e sem reduzir movimento. Desligado, a luz fica em repouso. */
  enabled: boolean;
  /** Relógio do AudioContext, no mesmo eixo de `anchor.start`. */
  now: () => number;
  /** Opcional: a luz solta acima da roda saiu da tela (issue 166); o marcador vive nos blocos. */
  light?: RefObject<HTMLElement | null>;
  /**
   * Opcional: recebe `data-beat` (tempo no compasso). Com `markChildren`, o filho do tempo atual
   * ganha `data-current` quando o plano de piscadas o manda (independe de `enabled`), e
   * `data-flash` quando o tempo pisca (só com `enabled`).
   */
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
    const lightEl = light?.current ?? null;
    const beatsEl = beats?.current ?? null;
    let frame = 0;

    const paint = () => {
      const t = now();
      if (lightEl && enabled) lightEl.style.opacity = String(flashLevel(anchor, t));
      const tempo = tempoNow(anchor, t);
      if (beatsEl && tempo !== null) {
        const { beatInBar } = tempo;
        beatsEl.dataset.beat = String(beatInBar);
        if (markChildren) {
          // O anel segue o plano de piscadas (acima de 3 por segundo, só o tempo 1), com ou sem a
          // chave. `data-flash` só com a chave ligada e o tempo piscando.
          const ringed = beatRingsNow(anchor, t);
          const flashing = enabled && beatFlashesNow(anchor, t);
          Array.from(beatsEl.children).forEach((child, i) => {
            if (i === beatInBar && ringed) {
              child.setAttribute('data-current', 'true');
              if (flashing) child.setAttribute('data-flash', 'true');
              else child.removeAttribute('data-flash');
            } else {
              child.removeAttribute('data-current');
              child.removeAttribute('data-flash');
            }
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
        Array.from(beatsEl.children).forEach((child) => {
          child.removeAttribute('data-current');
          child.removeAttribute('data-flash');
        });
      }
    };
  }, [active, anchor, enabled, now, light, beats, markChildren]);
}
