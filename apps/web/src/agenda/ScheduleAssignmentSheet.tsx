import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi, MemberEntry } from './agendaApi';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  SCHEDULE_TITLE_MAX,
} from './schedules';
import type { Assignment, Role } from './types';

export interface ScheduleAssignmentSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  /** A página recarrega a lista; a folha fecha antes. */
  onCreated: () => void;
}

type Step = 'schedule' | 'assign';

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

export function ScheduleAssignmentSheet({
  api,
  ministryId,
  createdBy,
  returnTo,
  onClose,
  onCreated,
}: ScheduleAssignmentSheetProps) {
  const base = useId();
  const titleId = `${base}-sheet-title`;
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('schedule');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // State para step 2 (assign)
  const [roles, setRoles] = useState<Role[]>([]);
  const [members, setMembers] = useState<MemberEntry[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);
  const [unavailableMembers, setUnavailableMembers] = useState<Map<string, string>>(new Map());
  const [assignments, setAssignments] = useState<Map<string, Set<string>>>(new Map());
  const [conflictWarning, setConflictWarning] = useState('');

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function goToAssign(event: FormEvent<HTMLFormElement>) {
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

    // Carregar funções, membros e indisponibilidades
    setBusy(true);
    setServerError(null);
    try {
      setRolesLoading(true);
      setMembersLoading(true);
      const [rolesData, membersData, unavailData] = await Promise.all([
        api.listRoles(ministryId),
        api.listMembers(ministryId),
        api.getMembersUnavailableByDate(ministryId, date),
      ]);
      setRoles(rolesData);
      setMembers(membersData);
      setUnavailableMembers(unavailData);
      setAssignments(new Map());
      updateConflictWarning(new Map(), unavailData);
      setStep('assign');
    } catch {
      setServerError('Não foi possível carregar. Tente de novo.');
    } finally {
      setBusy(false);
      setRolesLoading(false);
      setMembersLoading(false);
    }
  }

  function updateConflictWarning(assigned: Map<string, Set<string>>, unavail: Map<string, string>) {
    const conflicts: string[] = [];
    assigned.forEach((memberIds) => {
      memberIds.forEach((memberId) => {
        if (unavail.has(memberId) && !conflicts.includes(memberId)) {
          conflicts.push(memberId);
        }
      });
    });
    setConflictWarning(
      conflicts.length > 0
        ? `Aviso: ${conflicts.length} membro(s) marcado(s) está(estão) indisponível(is) nessa data. Deixar escalar assim mesmo?`
        : '',
    );
  }

  function toggleMemberForRole(roleId: string, memberId: string) {
    const nextAssignments = new Map(assignments);
    const memberSet = nextAssignments.get(roleId) ?? new Set();
    const nextSet = new Set(memberSet);
    if (nextSet.has(memberId)) {
      nextSet.delete(memberId);
    } else {
      nextSet.add(memberId);
    }
    if (nextSet.size > 0) {
      nextAssignments.set(roleId, nextSet);
    } else {
      nextAssignments.delete(roleId);
    }
    setAssignments(nextAssignments);
    updateConflictWarning(nextAssignments, unavailableMembers);
  }


  async function submit(event: FormEvent<HTMLFormElement> | null = null) {
    if (event) event.preventDefault();
    if (busy) return;

    setBusy(true);
    setServerError(null);
    try {
      // Montar array de atribuições
      const assignmentList: Assignment[] = [];
      assignments.forEach((memberIds, roleId) => {
        memberIds.forEach((memberId) => {
          assignmentList.push({
            id: `${memberId}_${roleId}`,
            memberId,
            roleId,
            ministryId,
            scheduleId: '', // Será preenchido pelo servidor
            date,
            status: 'pending',
            createdAt: null,
            createdBy,
          });
        });
      });

      await api.createScheduleWithAssignments(ministryId, { title: title.trim(), date, time, createdBy }, assignmentList);
      onCreated();
    } catch {
      setBusy(false);
      setServerError(CREATE_FALLBACK);
    }
  }

  if (step === 'schedule') {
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
          <form className="gestao-sheet-form" onSubmit={(e) => void goToAssign(e)} noValidate>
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
                Próximo
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Step 2: Assign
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
          Escolher músicos
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          {conflictWarning && (
            <p role="alert" className="error-box">
              {conflictWarning}
            </p>
          )}

          {rolesLoading || membersLoading ? (
            <Skeleton />
          ) : roles.length === 0 ? (
            <div className="empty-card">
              <p className="empty-card-title">Nenhuma função cadastrada</p>
              <p className="empty-card-text">Adicione funções antes de criar escalas.</p>
            </div>
          ) : (
            <div className="roles-grid">
              {roles.map((role) => (
                <fieldset key={role.id} className="role-section">
                  <legend className="role-name">{role.name}</legend>
                  <div className="members-chips">
                    {members.map((member) => {
                      const isSelected = assignments.get(role.id)?.has(member.uid) ?? false;
                      const isUnavailable = unavailableMembers.has(member.uid);
                      const reason = unavailableMembers.get(member.uid) ?? '';
                      return (
                        <div
                          key={member.uid}
                          className={`member-chip ${isSelected ? 'selected' : ''} ${isUnavailable ? 'unavailable' : ''}`}
                        >
                          <input
                            type="checkbox"
                            id={`${base}-${role.id}-${member.uid}`}
                            checked={isSelected}
                            disabled={isUnavailable}
                            onChange={() => toggleMemberForRole(role.id, member.uid)}
                            aria-label={member.displayName ?? member.email ?? 'Membro'}
                          />
                          <label htmlFor={`${base}-${role.id}-${member.uid}`}>
                            {member.displayName ?? member.email}
                          </label>
                          {isUnavailable && reason && (
                            <span className="chip-reason">{reason}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          )}

          {serverError && (
            <p role="alert" className="error-box">
              {serverError}
            </p>
          )}

          <div className="sheet-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setStep('schedule')}
              disabled={busy}
            >
              Voltar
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

function Skeleton() {
  return (
    <ul className="person-list" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="person-row">
          <span className="skeleton skeleton-avatar" aria-hidden="true" />
          <span className="person-row-text" aria-hidden="true">
            <span className="skeleton skeleton-title" />
            <span className="skeleton skeleton-line" />
          </span>
        </li>
      ))}
      <li className="sr-only">Carregando…</li>
    </ul>
  );
}
