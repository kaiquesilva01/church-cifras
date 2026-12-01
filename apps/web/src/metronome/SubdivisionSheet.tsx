import { useId, useRef, useState, type ReactElement } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { Subdivision } from './pattern';

export interface SubdivisionSheetProps {
  open: boolean;
  value: Subdivision;
  onConfirm(subdivision: Subdivision): void;
  onClose(): void;
}

/** Ícones da referência (sem cor fixa: herdam `currentColor`). */
export const SUBDIVISION_ICONS: Record<Subdivision, ReactElement> = {
  quarter: (
    <svg width="24" height="26" viewBox="0 0 28 32" fill="currentColor" aria-hidden="true">
      <ellipse cx="11" cy="24" rx="5.2" ry="3.8" transform="rotate(-22 11 24)" />
      <rect x="14.5" y="5" width="2.2" height="19" rx="1" />
    </svg>
  ),
  eighth: (
    <svg width="28" height="26" viewBox="0 0 34 32" fill="currentColor" aria-hidden="true">
      <ellipse cx="8" cy="24" rx="4.5" ry="3.3" transform="rotate(-22 8 24)" />
      <ellipse cx="23" cy="24" rx="4.5" ry="3.3" transform="rotate(-22 23 24)" />
      <rect x="11" y="6" width="2" height="18" />
      <rect x="26" y="6" width="2" height="18" />
      <rect x="11" y="5" width="17" height="3.2" rx="1" />
    </svg>
  ),
  triplet: (
    <svg width="34" height="26" viewBox="0 0 42 32" fill="currentColor" aria-hidden="true">
      <text x="21" y="9" textAnchor="middle" fontSize="9" fontWeight="700">
        3
      </text>
      <ellipse cx="7" cy="25" rx="3.8" ry="2.8" transform="rotate(-22 7 25)" />
      <ellipse cx="20" cy="25" rx="3.8" ry="2.8" transform="rotate(-22 20 25)" />
      <ellipse cx="33" cy="25" rx="3.8" ry="2.8" transform="rotate(-22 33 25)" />
      <rect x="9.5" y="12" width="1.8" height="13" />
      <rect x="22.5" y="12" width="1.8" height="13" />
      <rect x="35.5" y="12" width="1.8" height="13" />
      <rect x="9.5" y="11" width="27.8" height="2.6" rx="1" />
    </svg>
  ),
  sixteenth: (
    <svg width="34" height="26" viewBox="0 0 44 32" fill="currentColor" aria-hidden="true">
      <ellipse cx="6.5" cy="25" rx="3.5" ry="2.6" transform="rotate(-22 6.5 25)" />
      <ellipse cx="16.5" cy="25" rx="3.5" ry="2.6" transform="rotate(-22 16.5 25)" />
      <ellipse cx="26.5" cy="25" rx="3.5" ry="2.6" transform="rotate(-22 26.5 25)" />
      <ellipse cx="36.5" cy="25" rx="3.5" ry="2.6" transform="rotate(-22 36.5 25)" />
      <rect x="9" y="7" width="1.7" height="18" />
      <rect x="19" y="7" width="1.7" height="18" />
      <rect x="29" y="7" width="1.7" height="18" />
      <rect x="39" y="7" width="1.7" height="18" />
      <rect x="9" y="6" width="31.7" height="2.6" rx="0.8" />
      <rect x="9" y="10.5" width="31.7" height="2.6" rx="0.8" />
    </svg>
  ),
  dotted: (
    <svg width="30" height="26" viewBox="0 0 36 32" fill="currentColor" aria-hidden="true">
      <ellipse cx="9" cy="24" rx="4.4" ry="3.2" transform="rotate(-22 9 24)" />
      <circle cx="16.5" cy="24" r="1.8" />
      <ellipse cx="25" cy="24" rx="4.4" ry="3.2" transform="rotate(-22 25 24)" />
      <rect x="12" y="6" width="2" height="18" />
      <rect x="28" y="6" width="2" height="18" />
      <rect x="12" y="5" width="18" height="3" rx="1" />
      <rect x="22" y="9.5" width="8" height="2.6" rx="0.8" />
    </svg>
  ),
  offbeat: (
    <svg width="28" height="26" viewBox="0 0 34 32" fill="currentColor" aria-hidden="true">
      <path
        d="M9 14c1.5 0 2.5 1 2.5 2.2 0 1.4-1.3 2.5-2.8 4.8l-1.5 2.5"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="8.5" cy="14.5" r="1.6" />
      <ellipse cx="22" cy="24" rx="4.6" ry="3.4" transform="rotate(-22 22 24)" />
      <rect x="25.2" y="6" width="2" height="18" />
      <path
        d="M26 6c3 2 5 4.5 4.2 8"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  ),
};

/** Ordem e nomes da referência. */
export const SUBDIVISION_OPTIONS: readonly { id: Subdivision; name: string }[] = [
  { id: 'quarter', name: 'Semínima' },
  { id: 'eighth', name: 'Colcheias' },
  { id: 'triplet', name: 'Tercina' },
  { id: 'sixteenth', name: 'Semicolcheias' },
  { id: 'dotted', name: 'Pontuada' },
  { id: 'offbeat', name: 'Contratempo' },
];

/** Folha da subdivisão. Fechada, não renderiza nada; reabrir parte do valor atual. */
export function SubdivisionSheet(props: SubdivisionSheetProps) {
  if (!props.open) return null;
  return <SubdivisionSheetBody {...props} />;
}

function SubdivisionSheetBody({ value, onConfirm, onClose }: Omit<SubdivisionSheetProps, 'open'>) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<Subdivision>(value);

  useFocusTrap(rootRef, { onEscape: onClose });

  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet met-subdivision-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Subdivisão
        </h2>
        <div role="group" aria-label="Subdivisões" className="met-options met-options-3">
          {SUBDIVISION_OPTIONS.map((option) => {
            const selected = option.id === chosen;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                className={selected ? 'met-option is-selected' : 'met-option'}
                onClick={() => setChosen(option.id)}
              >
                {SUBDIVISION_ICONS[option.id]}
                <span>{option.name}</span>
              </button>
            );
          })}
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary sheet-actions-primary"
            onClick={() => {
              onConfirm(chosen);
              onClose();
            }}
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
