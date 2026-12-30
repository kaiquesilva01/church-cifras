import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import type { AssignmentPair } from './assignments';
import { EscalaTeamStep, type EscalaTeam } from './EscalaTeamStep';
import { MemberPickerDialog } from './MemberPickerDialog';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  SCHEDULE_TITLE_MAX,
} from './schedules';
import type { Role } from './types';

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
const OFFLINE = 'Sem conexão. Conecte-se à internet para criar a escala.';
const ignoreEscape = () => undefined;

/** Folha Nova escala em dois passos: os dados da escala e quem vai servir. Só grava no fim. */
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
  const [step, setStep] = useState<1 | 2>(1);
  const [team, setTeam] = useState<EscalaTeam | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<AssignmentPair[]>([]);
  const [picker, setPicker] = useState<{ role: Role; opener: HTMLElement } | null>(null);
  /** Campo que recebe o foco no passo 1: Título ao abrir, Data ao voltar do passo 2. */
  const formFocusRef = useRef(titleRef);

  // Com o seletor aberto por cima, Esc e Tab são dele.
  useFocusTrap(rootRef, {
    onEscape: picker ? ignoreEscape : onClose,
    trap: picker === null,
    busy,
    opener: returnTo,
  });
  useEffect(() => {
    if (step === 1) formFocusRef.current.current?.focus();
    else rootRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (step !== 2) return;
    let active = true;
    Promise.all([
      api.listRoles(ministryId),
      api.listMembers(ministryId),
      api.listUnavailabilityOn(ministryId, date),
    ]).then(
      ([roles, members, unavailability]) => {
        if (!active) return;
        const away = new Map(unavailability.map((item) => [item.memberId, item.reason ?? null]));
        setTeam({ roles, members, away });
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, date, step, attempt]);

  function loadTeam() {
    setTeam(null);
    setLoadError(false);
    setServerError(null);
    setAttempt((n) => n + 1);
  }

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    // No passo 2 um toque fora sem querer perderia a equipe escolhida: ali só Voltar ou Esc.
    if (event.target === event.currentTarget && step === 1) onClose();
  }

  function goToTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

    formFocusRef.current = dateRef;
    loadTeam();
    setStep(2);
  }

  async function create() {
    if (busy || !team) return;
    if (!navigator.onLine) {
      setServerError(OFFLINE);
      return;
    }
    // Na ordem da tela, e só quem ainda aparece nela (função ou pessoa pode ter saído no meio).
    const pairs = team.roles.flatMap((role) =>
      selected.filter(
        (pair) => pair.roleId === role.id && team.members.some((m) => m.uid === pair.memberId),
      ),
    );
    setBusy(true);
    setServerError(null);
    try {
      await api.createScheduleWithAssignments(
        ministryId,
        { title: title.trim(), date, time, createdBy },
        pairs,
      );
      onCreated();
    } catch {
      setBusy(false);
      // A recusa pode ser função excluída ou pessoa que saiu: a equipe atual tira quem sumiu.
      loadTeam();
      setServerError(CREATE_FALLBACK);
    }
  }

  return (
    <>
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
          <div>
            <p className="section-eyebrow">Passo {step} de 2</p>
            <h2 id={titleId} className="sheet-title">
              {step === 1 ? 'Nova escala' : 'Quem vai servir'}
            </h2>
          </div>
          {step === 1 ? (
            <form className="gestao-sheet-form" onSubmit={goToTeam} noValidate>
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
                />
                {errors.time && (
                  <p id={`${base}-time-error`} className="field-error">
                    {errors.time}
                  </p>
                )}
              </div>
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={onClose}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary sheet-actions-primary">
                  Continuar
                </button>
              </div>
            </form>
          ) : (
            <>
              <EscalaTeamStep
                team={team}
                loadError={loadError}
                onRetry={() => {
                  loadTeam();
                  // O botão some: o foco fica na folha.
                  rootRef.current?.focus();
                }}
                selected={selected}
                disabled={busy}
                onAdd={(role, opener) => setPicker({ role, opener })}
                onRemove={(pair) => setSelected((prev) => prev.filter((p) => p !== pair))}
              />
              {serverError && (
                <p role="alert" className="error-box">
                  {serverError}
                </p>
              )}
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={() => setStep(1)} disabled={busy}>
                  Voltar
                </button>
                <button
                  type="button"
                  className="btn btn-primary sheet-actions-primary"
                  onClick={() => void create()}
                  disabled={busy || loadError || !team}
                  aria-busy={busy}
                >
                  Criar escala
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {picker && team && (
        <MemberPickerDialog
          role={picker.role}
          members={team.members}
          away={team.away}
          assignedIds={
            new Set(selected.filter((p) => p.roleId === picker.role.id).map((p) => p.memberId))
          }
          opener={picker.opener}
          onPick={(memberId) => {
            setSelected((prev) => [...prev, { memberId, roleId: picker.role.id }]);
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  );
}
