import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import type { Unavailability } from './types';
import { checkReason, checkUnavailabilityDate, unavailabilityId } from './unavailability';

export interface NovaIndisponibilidadeSheetProps {
  api: AgendaApi;
  ministryId: string;
  memberId: string;
  memberName: string;
  /** Datas que a pessoa já registrou (checagem local, antes da ida ao servidor). */
  takenDates: ReadonlySet<string>;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onCreated: (item: Unavailability) => void;
}

const MESSAGES = {
  dateEmpty: 'Escolha a data.',
  dateTaken: 'Você já registrou indisponibilidade nessa data.',
  reasonTooLong: 'Use até 120 caracteres.',
} as const;
export const CREATE_FALLBACK = 'Não foi possível registrar. Tente de novo.';

const isPermissionDenied = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';

export function NovaIndisponibilidadeSheet({
  api,
  ministryId,
  memberId,
  memberName,
  takenDates,
  returnTo,
  onClose,
  onCreated,
}: NovaIndisponibilidadeSheetProps) {
  const titleId = useId();
  const memberNameId = useId();
  const dateId = useId();
  const dateErrorId = useId();
  const reasonId = useId();
  const reasonErrorId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    // Músico é somente leitura e não recebe foco: o primeiro campo editável é a Data.
    dateRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // 'invalid' não ocorre com input type=date; a mesma mensagem de vazio serve.
    if (checkUnavailabilityDate(date)) {
      setDateError(MESSAGES.dateEmpty);
      dateRef.current?.focus();
      return;
    }
    if (takenDates.has(date)) {
      setDateError(MESSAGES.dateTaken);
      dateRef.current?.focus();
      return;
    }
    if (checkReason(reason) === 'too-long') {
      setReasonError(MESSAGES.reasonTooLong);
      reasonRef.current?.focus();
      return;
    }
    setDateError(null);
    setReasonError(null);
    const id = unavailabilityId(memberId, date);
    const trimmed = reason.trim();
    // D6: motivo vazio não grava a chave `reason`.
    const reasonPart = trimmed ? { reason: trimmed } : {};
    setBusy(true);
    setServerError(null);
    try {
      await api.createUnavailability(ministryId, { id, memberId, date, ...reasonPart });
      onCreated({ id, memberId, date, ...reasonPart, createdAt: null, createdBy: memberId });
    } catch (error) {
      setBusy(false);
      if (isPermissionDenied(error)) {
        // D8: o doc já existe e update é negado; vira duplicata no campo, não alerta de página.
        setDateError(MESSAGES.dateTaken);
        dateRef.current?.focus();
      } else {
        setServerError(CREATE_FALLBACK);
      }
    }
  }

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Nova indisponibilidade
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={memberNameId}>Músico</label>
            <input id={memberNameId} className="input" value={memberName} readOnly />
          </div>
          <div className="field">
            <label htmlFor={dateId}>Data</label>
            <input
              id={dateId}
              ref={dateRef}
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? dateErrorId : undefined}
              disabled={busy}
            />
            {dateError && (
              <p id={dateErrorId} className="field-error">
                {dateError}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={reasonId}>Motivo (opcional)</label>
            {/* Sem maxLength: o erro aparece no campo em vez de cortar a digitação. */}
            <input
              id={reasonId}
              ref={reasonRef}
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? reasonErrorId : undefined}
              disabled={busy}
            />
            {reasonError && (
              <p id={reasonErrorId} className="field-error">
                {reasonError}
              </p>
            )}
          </div>
          {serverError && (
            <p role="alert" className="error-box">
              {serverError}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary sheet-actions-primary"
              disabled={busy}
              aria-busy={busy}
            >
              Registrar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
