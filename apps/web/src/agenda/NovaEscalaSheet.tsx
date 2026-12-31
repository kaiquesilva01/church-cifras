import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { shiftDate, todayLocal } from '../setlists/dates';
import { weekdayIndex } from '../ui/screenDate';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import type { AssignmentPair } from './assignments';
import { EscalaTeamStep, type EscalaTeam } from './EscalaTeamStep';
import { UndoToast } from '../ui/UndoToast';
import { CalendarIcon, PencilIcon, RepeatIcon } from './icons';
import { lastTeam } from './lastTeam';
import { MemberPickerDialog } from './MemberPickerDialog';
import { NovaFuncaoSheet } from './NovaFuncaoSheet';
import { OccurrenceList } from './OccurrenceList';
import { QuickPicks, type QuickPick } from './QuickPicks';
import {
  createReplicated,
  datesSummary,
  occurrencesFor,
  repeatDates,
  repeatLabel,
  ReplicationLeftoverError,
} from './replication';
import { ScheduleCreatedDialog, type CreatedSchedule } from './ScheduleCreatedDialog';
import { shortDate } from './scheduleDate';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  SCHEDULE_TITLE_MAX,
} from './schedules';
import { memberLabel } from './memberLabel';
import { insertRole } from './roles';
import type { Role, Schedule } from './types';

export interface NovaEscalaSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  /** Gravou: a página recarrega a lista. A confirmação continua aberta até `onClose` ou `onOpen`. */
  onCreated: () => void;
  /** "Continuar editando": abre a escala criada. */
  onOpen: (scheduleId: string) => void;
  initialDate?: string;
  /** Quem abriu só quer a escala de volta: recebe a da data escolhida, sem a confirmação. */
  onDone?: (schedule: Pick<Schedule, 'id' | 'title' | 'date' | 'time'>) => void;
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
const CREATE_MANY_FALLBACK = 'Não foi possível criar as escalas. Tente de novo.';
const OFFLINE = 'Sem conexão. Conecte-se à internet para criar a escala.';
const REPEAT_FALLBACK = 'Não foi possível buscar a última equipe. Tente de novo.';
const ignoreEscape = () => undefined;

const TITLE_PICKS = ['Culto de Quinta', 'Domingo Manhã', 'Domingo Noite', 'Santa Ceia'].map(
  (title): QuickPick => ({ label: title, value: title }),
);
const TIME_PICKS = ['09:00', '19:30', '20:00'].map((time): QuickPick => ({
  label: time,
  value: time,
}));

/** Hoje e o próximo domingo (num domingo, o da semana que vem). */
function datePicks(today: string): QuickPick[] {
  return [
    { label: 'Hoje', value: today },
    { label: 'Domingo', value: shiftDate(today, 7 - weekdayIndex(today)) },
  ];
}

const people = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

/** Folha Nova escala em dois passos: os dados da escala e quem vai servir. Só grava no fim. */
export function NovaEscalaSheet({
  api,
  ministryId,
  createdBy,
  returnTo,
  onClose,
  onCreated,
  onOpen,
  initialDate = '',
  onDone,
}: NovaEscalaSheetProps) {
  const base = useId();
  const titleId = `${base}-sheet-title`;
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState('');
  const [dayPicks] = useState(() => datePicks(todayLocal(new Date())));
  const [replicate, setReplicate] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [team, setTeam] = useState<EscalaTeam | null>(null);
  /** Quem está indisponível em cada data replicada; vazio quando não replica. */
  const [awayOn, setAwayOn] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<AssignmentPair[]>([]);
  const [picker, setPicker] = useState<{ role: Role; opener: HTMLElement } | null>(null);
  const [newRole, setNewRole] = useState<{ opener: HTMLElement } | null>(null);
  const [repeating, setRepeating] = useState(false);
  /** Resposta do Repetir quando ele não preenche nada. */
  const [note, setNote] = useState<string | null>(null);
  /** Última remoção ou preenchimento, com a equipe de antes. Some na mudança seguinte. */
  const [undo, setUndo] = useState<{
    id: number;
    message: string;
    before: AssignmentPair[];
  } | null>(null);
  /** Dois avisos iguais seguidos: cada um conta o próprio tempo. */
  const undoCount = useRef(0);
  const [created, setCreated] = useState<CreatedSchedule | null>(null);
  /** Campo que recebe o foco no passo 1: Título ao abrir, Data ao voltar do passo 2. */
  const formFocusRef = useRef(titleRef);

  // Com outra folha aberta por cima, Esc e Tab são dela.
  const covered = picker !== null || newRole !== null || created !== null;
  const locked = busy || repeating;
  useFocusTrap(rootRef, {
    onEscape: covered ? ignoreEscape : onClose,
    trap: !covered,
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
    const later = replicate ? repeatDates(date) : [];
    Promise.all([
      api.listRoles(ministryId),
      api.listMembers(ministryId),
      api.listUnavailabilityOn(ministryId, date),
      Promise.all(later.map((day) => api.listUnavailabilityOn(ministryId, day))),
    ]).then(
      ([roles, members, unavailability, laterUnavailability]) => {
        if (!active) return;
        setAwayOn(
          new Map(
            later.map((day, i) => [
              day,
              new Set(laterUnavailability[i]?.map((item) => item.memberId)),
            ]),
          ),
        );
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
  }, [api, ministryId, date, replicate, step, attempt]);

  // Na ordem da tela, e só quem ainda aparece nela (função ou pessoa pode ter saído no meio).
  const pairs = !team
    ? []
    : team.roles.flatMap((role) =>
        selected.filter(
          (pair) => pair.roleId === role.id && team.members.some((m) => m.uid === pair.memberId),
        ),
      );
  const filled = new Set(pairs.map((p) => p.roleId)).size;
  const headcount = new Set(pairs.map((p) => p.memberId)).size;
  const total = team?.roles.length ?? 0;
  const later = repeatDates(date);
  const occurrences = team ? occurrencesFor(pairs, awayOn) : [];
  const incomplete = occurrences.filter(({ skipped }) => skipped.length > 0).length;
  const scheduleCount = 1 + occurrences.length;

  function changeTeam(next: AssignmentPair[], undoMessage?: string) {
    setUndo(
      undoMessage ? { id: ++undoCount.current, message: undoMessage, before: selected } : null,
    );
    setNote(null);
    setSelected(next);
  }

  async function repeatLast() {
    if (!team || locked) return;
    const empty = team.roles.filter((role) => !pairs.some((p) => p.roleId === role.id));
    if (empty.length === 0) {
      setNote('Todas as funções já estão preenchidas.');
      return;
    }
    setNote(null);
    // Um Desfazer tocado durante a leitura seria sobrescrito pelo que ela traz.
    setUndo(null);
    // O botão vai ser desabilitado: o foco fica na folha.
    rootRef.current?.focus();
    setRepeating(true);
    try {
      const last = await lastTeam(api, ministryId, { date, time });
      const added = (last?.pairs ?? []).filter(
        (p) =>
          empty.some((role) => role.id === p.roleId) &&
          team.members.some((m) => m.uid === p.memberId),
      );
      if (!last) setNote('Nenhuma escala anterior tem equipe para repetir.');
      else if (added.length === 0) setNote('A última equipe não tem ninguém para o que falta.');
      else {
        changeTeam(
          [...pairs, ...added],
          `Equipe de “${last.schedule.title}” (${shortDate(last.schedule.date)}) repetida`,
        );
      }
    } catch {
      setNote(REPEAT_FALLBACK);
    } finally {
      setRepeating(false);
    }
  }

  function loadTeam() {
    setTeam(null);
    setLoadError(false);
    setServerError(null);
    setAttempt((n) => n + 1);
  }

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    // Com alguém escolhido, um toque fora sem querer perderia a equipe.
    if (event.target === event.currentTarget && !busy && selected.length === 0) onClose();
  }

  /** Muda um campo do passo 1; o erro dele some, porque a pessoa já está corrigindo. */
  function change(field: keyof FieldErrors, value: string) {
    ({ title: setTitle, date: setDate, time: setTime })[field](value);
    setErrors((prev) => ({ ...prev, [field]: undefined }));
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
    if (locked || !team) return;
    if (!navigator.onLine) {
      setServerError(OFFLINE);
      return;
    }
    setBusy(true);
    setUndo(null);
    setServerError(null);
    try {
      const schedule = { title: title.trim(), time };
      const id = await createReplicated(api, ministryId, { ...schedule, createdBy }, [
        { date, pairs },
        ...occurrences,
      ]);
      setBusy(false);
      onCreated();
      if (onDone) onDone({ ...schedule, date, id });
      else setCreated({ ...schedule, date, id, pairs, occurrences });
    } catch (error) {
      setBusy(false);
      // A recusa pode ser função excluída ou pessoa que saiu: a equipe atual tira quem sumiu.
      loadTeam();
      if (error instanceof ReplicationLeftoverError) {
        setServerError(
          `A criação falhou no meio e ficou escala criada em ${datesSummary(error.dates)}. Exclua na Agenda antes de tentar de novo.`,
        );
        onCreated();
      } else setServerError(occurrences.length > 0 ? CREATE_MANY_FALLBACK : CREATE_FALLBACK);
    }
  }

  const empty = team !== null && headcount === 0;
  const createLabel =
    scheduleCount > 1
      ? `Criar ${scheduleCount} ${empty ? 'vazias' : 'escalas'}`
      : empty
        ? 'Criar vazia'
        : 'Criar escala';

  if (created && team) {
    return (
      <ScheduleCreatedDialog
        created={created}
        team={team}
        opener={returnTo ?? null}
        onClose={onClose}
        onOpen={() => onOpen(created.id)}
      />
    );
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
          className={step === 1 ? 'sheet passo-dados' : 'sheet passo-equipe'}
        >
          <span className="sheet-handle" aria-hidden="true" />
          <div className="passo-topo">
            <div className="passo-linha">
              <span className="passo-barras" aria-hidden="true">
                <span className="passo-barra passo-barra--feita" />
                <span className={step === 2 ? 'passo-barra passo-barra--feita' : 'passo-barra'} />
              </span>
              <p className="section-eyebrow">Passo {step} de 2</p>
              <button
                type="button"
                className="dialog-close"
                aria-label="Fechar"
                onClick={onClose}
                disabled={busy}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <div className="passo-titulo">
              <h2 id={titleId} className="sheet-title">
                {step === 1 ? 'Nova escala' : 'Quem vai servir'}
              </h2>
              {step === 2 && total > 0 && (
                <span className="equipe-contagem">
                  {headcount === 0
                    ? `${filled}/${total} funções`
                    : `${filled}/${total} · ${people(headcount)}`}
                </span>
              )}
            </div>
            {step === 1 && (
              <p className="passo-apoio">
                Defina o título, a data e o horário antes de escolher a equipe.
              </p>
            )}
            {step === 2 && (
              <div className="passo-contexto">
                <CalendarIcon />
                <span className="passo-contexto-texto">
                  {title.trim()} · {shortDate(date)} · {time}
                </span>
                <button
                  type="button"
                  className="passo-editar"
                  aria-label="Editar título, data e horário"
                  onClick={() => setStep(1)}
                  disabled={locked}
                >
                  <PencilIcon />
                </button>
              </div>
            )}
            {step === 2 && total > 0 && (
              <div className="passo-progresso">
                <span className="passo-trilho" aria-hidden="true">
                  <span style={{ width: `${Math.round((filled / total) * 100)}%` }} />
                </span>
                <button
                  type="button"
                  className="passo-repetir"
                  onClick={() => void repeatLast()}
                  disabled={locked}
                  aria-busy={repeating}
                >
                  <RepeatIcon />
                  Repetir última equipe
                </button>
              </div>
            )}
            {step === 2 && (
              <p role="status" className={note ? 'passo-nota' : 'sr-only'}>
                {note}
              </p>
            )}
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
                  placeholder="Ex.: Culto de Quinta, Vigília…"
                  onChange={(e) => change('title', e.target.value)}
                  aria-invalid={errors.title ? true : undefined}
                  aria-describedby={errors.title ? `${base}-title-error` : undefined}
                />
                {errors.title && (
                  <p id={`${base}-title-error`} className="field-error">
                    {errors.title}
                  </p>
                )}
                <QuickPicks
                  label="Sugestões de nome"
                  picks={TITLE_PICKS}
                  value={title.trim()}
                  onPick={(value) => change('title', value)}
                />
              </div>
              <div className="passo-dia-hora">
                <div className="field">
                  <label htmlFor={`${base}-date`}>Data</label>
                  <input
                    id={`${base}-date`}
                    ref={dateRef}
                    type="date"
                    className="input"
                    value={date}
                    onChange={(e) => change('date', e.target.value)}
                    aria-invalid={errors.date ? true : undefined}
                    aria-describedby={errors.date ? `${base}-date-error` : undefined}
                  />
                  {errors.date && (
                    <p id={`${base}-date-error`} className="field-error">
                      {errors.date}
                    </p>
                  )}
                  <QuickPicks
                    label="Atalhos de dia"
                    picks={dayPicks}
                    value={date}
                    onPick={(value) => change('date', value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${base}-time`}>Horário</label>
                  <input
                    id={`${base}-time`}
                    ref={timeRef}
                    type="time"
                    className="input"
                    value={time}
                    onChange={(e) => change('time', e.target.value)}
                    aria-invalid={errors.time ? true : undefined}
                    aria-describedby={errors.time ? `${base}-time-error` : undefined}
                  />
                  {errors.time && (
                    <p id={`${base}-time-error`} className="field-error">
                      {errors.time}
                    </p>
                  )}
                  <QuickPicks
                    label="Atalhos de hora"
                    picks={TIME_PICKS}
                    value={time}
                    onPick={(value) => change('time', value)}
                  />
                </div>
              </div>
              {later.length > 0 && (
                <div className="replica-opcao">
                  <label className="replica-rotulo">
                    <input
                      type="checkbox"
                      checked={replicate}
                      onChange={(e) => setReplicate(e.target.checked)}
                      aria-describedby={replicate ? `${base}-replica` : undefined}
                    />
                    {repeatLabel(date)}
                  </label>
                  <div role="status">
                    {replicate && (
                      <p id={`${base}-replica`} className="replica-previa">
                        Serão {1 + later.length} escalas no mesmo horário:{' '}
                        <strong>{datesSummary([date, ...later])}</strong>. Quem estiver indisponível
                        em uma das outras datas fica fora só dela.
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div className="sheet-actions">
                <button type="button" className="btn" onClick={onClose}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary sheet-actions-primary">
                  Continuar <span aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="passo-lista">
                <EscalaTeamStep
                  team={team}
                  loadError={loadError}
                  onRetry={() => {
                    loadTeam();
                    // O botão some: o foco fica na folha.
                    rootRef.current?.focus();
                  }}
                  selected={selected}
                  disabled={locked}
                  onAdd={(role, opener) => setPicker({ role, opener })}
                  onRemove={(pair) => {
                    const person = team?.members.find((m) => m.uid === pair.memberId);
                    changeTeam(
                      selected.filter((p) => p !== pair),
                      `${person ? memberLabel(person) : 'Integrante'} removido`,
                    );
                  }}
                >
                  {occurrences.length > 0 && team && (
                    <section className="replica-resumo" aria-labelledby={`${base}-replica-titulo`}>
                      <h3 id={`${base}-replica-titulo`} className="section-eyebrow">
                        Também nestas datas
                      </h3>
                      <div role="status">
                        <OccurrenceList occurrences={occurrences} members={team.members} />
                      </div>
                    </section>
                  )}
                </EscalaTeamStep>
                {team && (
                  <button
                    type="button"
                    className="equipe-nova-funcao"
                    disabled={locked}
                    onClick={(event) => setNewRole({ opener: event.currentTarget })}
                  >
                    + Nova função
                  </button>
                )}
              </div>
              <div className="passo-rodape">
                {team && !serverError && (
                  <p className="passo-resumo">
                    {headcount === 0
                      ? 'Você pode criar vazia e definir a equipe depois'
                      : `${people(headcount)} em ${filled}/${total} funções`}
                    {scheduleCount > 1 && ` · ${scheduleCount} escalas`}
                    {incomplete > 0 &&
                      ` · equipe incompleta em ${incomplete} ${incomplete === 1 ? 'data' : 'datas'}`}
                  </p>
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
                    onClick={() => setStep(1)}
                    disabled={locked}
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    className={
                      empty
                        ? 'btn sheet-actions-primary passo-criar-vazia'
                        : 'btn btn-primary sheet-actions-primary'
                    }
                    onClick={() => void create()}
                    disabled={locked || loadError || !team}
                    aria-busy={busy}
                  >
                    {createLabel}
                  </button>
                </div>
              </div>
              {undo && (
                <UndoToast
                  key={undo.id}
                  message={undo.message}
                  actionLabel="Desfazer"
                  onAction={() => {
                    changeTeam(undo.before);
                    rootRef.current?.focus();
                  }}
                  onExpire={() => {
                    if (document.activeElement?.closest('.undo-toast')) rootRef.current?.focus();
                    setUndo(null);
                  }}
                />
              )}
            </>
          )}
        </div>
      </div>
      {picker && team && (
        <MemberPickerDialog
          role={picker.role}
          roles={team.roles}
          members={team.members}
          away={team.away}
          assigned={selected}
          opener={picker.opener}
          onPick={(memberIds) => {
            changeTeam([
              ...selected,
              ...memberIds.map((memberId) => ({ memberId, roleId: picker.role.id })),
            ]);
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {newRole && team && (
        <NovaFuncaoSheet
          api={api}
          ministryId={ministryId}
          createdBy={createdBy}
          existingIds={new Set(team.roles.map((r) => r.id))}
          returnTo={newRole.opener}
          onClose={() => setNewRole(null)}
          onCreated={(role) => {
            setTeam({ ...team, roles: insertRole(team.roles, role) });
            setNewRole(null);
          }}
        />
      )}
    </>
  );
}
