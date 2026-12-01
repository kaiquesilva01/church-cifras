import { useId, useRef } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { TIMBRES } from './clickSpec';
import type { MetronomePrefs } from './prefs';

export interface TimbreSheetProps {
  open: boolean;
  prefs: MetronomePrefs;
  onPrefs(patch: Partial<MetronomePrefs>): void;
  onClose(): void;
}

/** Folha de timbre e tátil. Escolhas valem na hora; "Concluir" só fecha. */
export function TimbreSheet(props: TimbreSheetProps) {
  if (!props.open) return null;
  return <TimbreSheetBody {...props} />;
}

function TimbreSheetBody({ prefs, onPrefs, onClose }: Omit<TimbreSheetProps, 'open'>) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useFocusTrap(rootRef, { onEscape: onClose });

  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet met-timbre-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Timbre e tátil
        </h2>
        <div role="group" aria-label="Timbres" className="met-options">
          {TIMBRES.map((timbre) => {
            const selected = timbre.id === prefs.timbre;
            return (
              <button
                key={timbre.id}
                type="button"
                aria-pressed={selected}
                className={selected ? 'met-option is-selected' : 'met-option'}
                onClick={() => onPrefs({ timbre: timbre.id })}
              >
                <span>{timbre.name}</span>
                <small>{timbre.desc}</small>
              </button>
            );
          })}
        </div>
        <div className="met-switches">
          <button
            type="button"
            role="switch"
            aria-checked={prefs.tick}
            className="met-switch"
            onClick={() => onPrefs({ tick: !prefs.tick })}
          >
            Clique mecânico na roda giratória
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.flash}
            className="met-switch"
            onClick={() => onPrefs({ flash: !prefs.flash })}
          >
            Piscar no tempo
          </button>
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn btn-primary sheet-actions-primary" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
