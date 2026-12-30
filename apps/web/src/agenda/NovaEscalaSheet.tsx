import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  SCHEDULE_TITLE_MAX,
} from './schedules';

export interface NovaEscalaSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  /** A página recarrega a lista; a folha fecha antes. */
  onCreated: () => void;
}

interface FieldErrors {
  title?: string;
  date?: string;
  time?: string;
}

const TITLE_MESSAGES = {
  empty: 'Digite o título da escala.',
  'too-long': `Use até ${SCHEDULE_TITLE_MAX} caracteres.`,
} as const;
export const CREATE_FALLBACK = 'Não foi possível criar a escala. Tente de novo.';

export function NovaEscalaSheet({
  api,
  ministryId,
  createdBy,
  returnTo,
  onClose,
  onCreated,
}: NovaEscalaSheetProps) {
  const base = useId();
  const titleId = `${base}-sheet-title`;
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: FieldErrors = {};
    const titleProblem = checkScheduleTitle(title);
    if (titleProblem) next.title = TITLE_MESSAGES[titleProblem];
    if (checkScheduleDate(date)) next.date = 'Escolha a data.';
    if (checkScheduleTime(time)) next.time = 'Escolha o horário.';
    setErrors(next);
    if (next.title) titleRef.current?.focus();
    else if (next.date) dateRef.current?.focus();
    else if (next.time) timeRef.current?.focus();
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    setServerError(null);
    try {
      await api.createSchedule(ministryId, {
        title: title.trim(),
        date,
        time,
        createdBy,
      });
      onCreated();
    } catch {
      setBusy(false);
      setServerError(CREATE_FALLBACK);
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
          Nova escala
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={`${base}-title`}>Título</label>
            <input
              id={`${base}-title`}
              ref={titleRef}
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? `${base}-title-error` : undefined}
              disabled={busy}
            />
            {errors.title && (
              <p id={`${base}-title-error`} className="field-error">
                {errors.title}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${base}-date`}>Data</label>
            <input
              id={`${base}-date`}
              ref={dateRef}
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={errors.date ? `${base}-date-error` : undefined}
              disabled={busy}
            />
            {errors.date && (
              <p id={`${base}-date-error`} className="field-error">
                {errors.date}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${base}-time`}>Horário</label>
            <input
              id={`${base}-time`}
              ref={timeRef}
              type="time"
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-invalid={errors.time ? true : undefined}
              aria-describedby={errors.time ? `${base}-time-error` : undefined}
              disabled={busy}
            />
            {errors.time && (
              <p id={`${base}-time-error`} className="field-error">
                {errors.time}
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
              Criar escala
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
