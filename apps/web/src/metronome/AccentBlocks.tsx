import type { RefObject } from 'react';
import { type Accent, toAccent } from './pattern';

interface AccentBlocksProps {
  accents: readonly Accent[];
  onCycle(index: number): void;
  /** Ligado ao `useBeatLight` (marca o tempo atual com `data-current` e, pisca, `data-flash`). */
  beatsRef?: RefObject<HTMLDivElement | null>;
  label?: string;
}

const ACCENT_NAME: Record<Accent, { css: string; name: string }> = {
  3: { css: 'forte', name: 'forte' },
  2: { css: 'medio', name: 'médio' },
  1: { css: 'normal', name: 'normal' },
  0: { css: 'mudo', name: 'mudo' },
};

const BARS = [0, 1, 2] as const;

/**
 * Blocos dos tempos do compasso: cada um é uma pilha de 3 barras, preenchidas de baixo para cima
 * conforme o acento (3 forte, 2 médio, 1 normal, 0 mudo). Sem número nem texto visível. Tocar num
 * bloco avança o acento (forte, médio, normal, mudo).
 */
export function AccentBlocks({ accents, onCycle, beatsRef, label }: AccentBlocksProps) {
  return (
    <div
      role="group"
      aria-label={label ?? 'Acentos do compasso'}
      ref={beatsRef}
      className="met-blocks"
    >
      {accents.map((accent, index) => {
        // Valor fora de 0 a 3 (dado externo) mostra como normal, sem quebrar o grupo.
        const level = toAccent(accent);
        const { css, name } = ACCENT_NAME[level];
        return (
          <button
            key={index}
            type="button"
            className={`met-block is-${css}`}
            data-level={level}
            aria-label={`Tempo ${index + 1}: ${name}. Toque para mudar`}
            onClick={() => onCycle(index)}
          >
            <span className="met-bars" aria-hidden="true">
              {BARS.map((bar) => (
                <i key={bar} className={bar < level ? 'met-bar is-on' : 'met-bar'} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
