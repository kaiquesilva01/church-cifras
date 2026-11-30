import { useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { BPM_MAX, BPM_MIN } from '@cifras/chords';
import { parseBpmInput, stepBpm } from './bpmInput';
import { useFocusTrap } from './useFocusTrap';

export interface BpmSheetProps {
  /** BPM atual da música; null quando ela ainda não tem andamento. */
  current: number | null;
  busy: boolean;
  /** Erro vindo do servidor, já em pt-BR. */
  error: string | null;
  onSave: (value: number | null) => void;
  onCancel: () => void;
}

/** Folha "Definir BPM" / "Editar BPM" (padrão `.sheet`). Valor fora de 40..220 não chama o servidor. */
export function BpmSheet({ current, busy, error, onSave, onCancel }: BpmSheetProps) {
  const titleId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(current === null ? '' : String(current));
  const [rangeError, setRangeError] = useState<string | null>(null);
  const hasBpm = current !== null;

  useFocusTrap(rootRef, { onEscape: onCancel, busy });

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onCancel();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = parseBpmInput(text);
    if (!parsed.ok) {
      setRangeError(parsed.message);
      return;
    }
    setRangeError(null);
    onSave(parsed.value);
  }

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet bpm-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          {hasBpm ? 'Editar BPM' : 'Definir BPM'}
        </h2>
        <form className="gestao-sheet-form" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor={inputId}>BPM</label>
            <div className="bpm-stepper">
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Diminuir BPM"
                disabled={busy}
                onClick={() => {
                  setText(String(stepBpm(text, -1)));
                  setRangeError(null);
                }}
              >
                −
              </button>
              <input
                id={inputId}
                className="input"
                type="number"
                inputMode="numeric"
                min={BPM_MIN}
                max={BPM_MAX}
                step={1}
                value={text}
                disabled={busy}
                onChange={(e) => {
                  setText(e.target.value);
                  setRangeError(null);
                }}
                aria-invalid={rangeError ? true : undefined}
                aria-describedby={rangeError ? `${inputId}-err` : `${inputId}-hint`}
              />
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Aumentar BPM"
                disabled={busy}
                onClick={() => {
                  setText(String(stepBpm(text, 1)));
                  setRangeError(null);
                }}
              >
                +
              </button>
            </div>
            {rangeError ? (
              <p id={`${inputId}-err`} className="field-error">
                {rangeError}
              </p>
            ) : (
              <p id={`${inputId}-hint`} className="field-help">
                {`De ${BPM_MIN} a ${BPM_MAX}.`}
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onCancel} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary sheet-actions-primary"
              disabled={busy}
              aria-busy={busy}
            >
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
          {hasBpm && (
            <button
              type="button"
              className="btn bpm-sheet-remove"
              disabled={busy}
              onClick={() => onSave(null)}
            >
              Remover BPM
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
