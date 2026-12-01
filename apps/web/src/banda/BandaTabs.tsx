import { useRef, type KeyboardEvent } from 'react';
import type { BandaTab } from './bandaTab';

interface Props {
  tab: BandaTab;
  onChange: (tab: BandaTab) => void;
  padPlaying: boolean;
  metronomePlaying: boolean;
}

const ORDER: readonly BandaTab[] = ['pad', 'metronomo'];
const LABEL: Record<BandaTab, string> = { pad: 'Pad', metronomo: 'Metrônomo' };

/** Abas internas da Banda (Pad e Metrônomo), no mesmo segmento em pílula de Músicas/Cantores. */
export function BandaTabs({ tab, onChange, padPlaying, metronomePlaying }: Props) {
  const refs = useRef<Partial<Record<BandaTab, HTMLButtonElement | null>>>({});
  const playing: Record<BandaTab, boolean> = { pad: padPlaying, metronomo: metronomePlaying };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = ORDER.indexOf(tab);
    const next = ORDER[(index + step + ORDER.length) % ORDER.length] ?? tab;
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="banda-tabs" role="tablist" aria-label="Seções da Banda">
      {ORDER.map((id) => {
        const selected = id === tab;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`banda-tab-${id}`}
            className="banda-tab"
            aria-selected={selected}
            aria-controls="banda-panel"
            aria-label={playing[id] ? `${LABEL[id]}, tocando` : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={onKeyDown}
          >
            {LABEL[id]}
            {playing[id] && <span className="banda-tab-dot" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
