import type { RefObject } from 'react';
import { type Accent, toAccent } from './pattern';

interface AccentBlocksProps {
  accents: readonly Accent[];
  onCycle(index: number): void;
  /** Ligado ao `useBeatLight` (marca o tempo atual com `data-current`). */
  beatsRef?: RefObject<HTMLDivElement | null>;
  label?: string;
}

const ACCENT_NAME: Record<Accent, { css: string; name: string }> = {
  3: { css: 'forte', name: 'forte' },
  2: { css: 'medio', name: 'médio' },
  1: { css: 'normal', name: 'normal' },
  0: { css: 'mudo', name: 'mudo' },
};

/** Blocos dos tempos do compasso. Tocar num bloco avança o acento (forte, médio, normal, mudo). */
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
        const { css, name } = ACCENT_NAME[toAccent(accent)];
        return (
          <button
            key={index}
            type="button"
            className={`met-block is-${css}`}
            aria-label={`Tempo ${index + 1}: ${name}. Toque para mudar`}
            onClick={() => onCycle(index)}
          >
            {index + 1}
          </button>
        );
      })}
    </div>
  );
}
