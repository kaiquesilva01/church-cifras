import { useId, useRef, useState } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { BackspaceIcon } from './icons';
import { BPM_MAX, BPM_MIN } from './pattern';

export interface MetronomeBpmSheetProps {
  open: boolean;
  bpm: number;
  onConfirm(bpm: number): void;
  onClose(): void;
}

const MAX_DIGITS = 3;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;
const RANGE_MESSAGE = `Use um valor de ${BPM_MIN} a ${BPM_MAX}.`;

/** Folha do BPM com teclado numérico. Fechada, não renderiza nada; reabrir zera o visor. */
export function MetronomeBpmSheet(props: MetronomeBpmSheetProps) {
  if (!props.open) return null;
  return <BpmSheetBody {...props} />;
}

function BpmSheetBody({ bpm, onConfirm, onClose }: Omit<MetronomeBpmSheetProps, 'open'>) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(String(bpm));
  // O primeiro dígito digitado substitui o valor atual; depois, os dígitos se somam.
  const [fresh, setFresh] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useFocusTrap(rootRef, { onEscape: onClose });

  function type(digit: string) {
    setError(null);
    setText((current) => {
      const base = fresh ? '' : current;
      return base.length >= MAX_DIGITS ? base : base + digit;
    });
    setFresh(false);
  }

  function erase() {
    setError(null);
    setText((current) => (fresh ? '' : current.slice(0, -1)));
    setFresh(false);
  }

  function confirm() {
    const value = Number(text);
    if (text === '' || !Number.isInteger(value) || value < BPM_MIN || value > BPM_MAX) {
      setError(RANGE_MESSAGE);
      return;
    }
    onConfirm(value);
    onClose();
  }

  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet met-bpm-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Digitar o BPM
        </h2>
        <p className="field-help">Digite entre 40 e 240 BPM</p>
        <output className="met-bpm-display" aria-label="BPM digitado">
          {text}
        </output>
        {error && (
          <p role="alert" className="met-error">
            {error}
          </p>
        )}
        <div className="met-keypad">
          {KEYS.map((key) => (
            <button key={key} type="button" className="met-key" onClick={() => type(key)}>
              {key}
            </button>
          ))}
          <button type="button" className="met-key" aria-label="Apagar" onClick={erase}>
            <BackspaceIcon />
          </button>
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary sheet-actions-primary" onClick={confirm}>
            Aplicar
          </button>
        </div>
      </div>
    </div>
  );
}
