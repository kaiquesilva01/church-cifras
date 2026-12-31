import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type RefObject,
} from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import type { Duties } from './duties';
import { PersonAvatar } from './PersonAvatar';
import { QuickPicks } from './QuickPicks';
import {
  checkReason,
  checkUnavailabilityDate,
  datesBetween,
  endOf,
  PERIOD_MAX_DAYS,
  startOf,
  unavailabilityId,
  type UnavailabilityPeriod,
} from './unavailability';

export interface NovaIndisponibilidadeSheetProps {
  api: AgendaApi;
  ministryId: string;
  /** Quem está usando a folha. */
  memberId: string;
  memberName: string;
  /** As outras pessoas do ministério: só o admin recebe, e escolhe de quem é a data. */
  others?: readonly { id: string; name: string }[];
  /** Preenchido: a folha muda este registro em vez de criar outro. */
  editing?: UnavailabilityPeriod;
  /** Ids (`memberId_date`) já registrados, fora os que estão sendo editados. */
  takenIds: ReadonlySet<string>;
  /** `null` enquanto carrega ou se a leitura falhou: a folha só deixa de avisar. */
  duties?: Duties | null;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onSaved: (dates: string[], memberId: string) => void;
  /** O servidor recusou: a lista de trás pode estar desatualizada. */
  onFailed?: () => void;
}

const MESSAGES = {
  dateEmpty: 'Escolha a data.',
  endEmpty: 'Escolha até quando.',
  endBefore: 'O fim precisa ser igual ou depois do início.',
  tooLong: `Registre até ${PERIOD_MAX_DAYS} dias de cada vez.`,
  dateTaken: 'Já há indisponibilidade registrada nessa data.',
  allTaken: 'Todos os dias desse período já estão registrados.',
  reasonTooLong: 'Use até 120 caracteres.',
} as const;
export const CREATE_FALLBACK = 'Não foi possível registrar. Tente de novo.';
const EDIT_FALLBACK = 'Não foi possível salvar. Feche, confira a lista e tente de novo.';
const OFFLINE = 'Sem conexão. Conecte-se à internet para registrar.';
const REASON_PICKS = ['Viagem', 'Trabalho', 'Saúde'];

const isPermissionDenied = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';

export function NovaIndisponibilidadeSheet({
  api,
  ministryId,
  memberId,
  memberName,
  others = [],
  editing,
  takenIds,
  duties = null,
  returnTo,
  onClose,
  onSaved,
  onFailed,
}: NovaIndisponibilidadeSheetProps) {
  const base = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const [who, setWho] = useState(editing?.memberId ?? memberId);
  const [isPeriod, setIsPeriod] = useState((editing?.dates.length ?? 1) > 1);
  const [start, setStart] = useState(editing ? startOf(editing) : '');
  const [end, setEnd] = useState(editing ? endOf(editing) : '');
  const [reason, setReason] = useState(editing?.reason ?? '');
  const [startError, setStartError] = useState<string | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    startRef.current?.focus();
  }, []);

  const wanted =
    start === '' ? [] : !isPeriod ? [start] : end === '' ? [] : (datesBetween(start, end) ?? []);
  const isTaken = (date: string) => takenIds.has(unavailabilityId(who, date));
  const taken = wanted.filter(isTaken);
  const isSelf = who === memberId;
  const whoName = isSelf
    ? memberName
    : (others.find((o) => o.id === who)?.name ?? 'Pessoa fora do ministério');

  const onDates = duties?.schedules.filter((s) => wanted.includes(s.date)) ?? [];
  // `duties` só traz a equipe das datas já registradas: para outra pessoa, lê a das datas escolhidas.
  const teamsToLoad = isSelf ? '' : onDates.map((s) => s.id).join(',');
  const [teamBusy, setTeamBusy] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (teamsToLoad === '') return;
    let active = true;
    void Promise.allSettled(
      teamsToLoad
        .split(',')
        .map(async (id) =>
          (await api.listAssignments(ministryId, id))
            .filter((a) => a.status !== 'absent')
            .map((a) => `${a.memberId}_${id}`),
        ),
    ).then((teams) => {
      // Uma equipe que não carregou fica no aviso genérico, "Há escala nesse dia".
      if (active) setTeamBusy(new Set(teams.flatMap((t) => ('value' in t ? t.value : []))));
    });
    return () => {
      active = false;
    };
  }, [api, ministryId, teamsToLoad]);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  function clearDateErrors() {
    setStartError(null);
    setEndError(null);
  }

  function failStart(message: string) {
    setStartError(message);
    startRef.current?.focus();
  }

  function failEnd(message: string) {
    setEndError(message);
    endRef.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    clearDateErrors();
    setReasonError(null);
    setServerError(null);
    // 'invalid' não ocorre com input type=date; a mesma mensagem de vazio serve.
    if (checkUnavailabilityDate(start)) return failStart(MESSAGES.dateEmpty);
    if (isPeriod) {
      if (checkUnavailabilityDate(end)) return failEnd(MESSAGES.endEmpty);
      if (end < start) return failEnd(MESSAGES.endBefore);
      if (wanted.length === 0) return failEnd(MESSAGES.tooLong);
    }
    if (taken.length === wanted.length) {
      return failStart(isPeriod ? MESSAGES.allTaken : MESSAGES.dateTaken);
    }
    if (checkReason(reason) === 'too-long') {
      setReasonError(MESSAGES.reasonTooLong);
      reasonRef.current?.focus();
      return;
    }
    if (!navigator.onLine) {
      setServerError(OFFLINE);
      return;
    }
    const before = editing?.dates ?? [];
    const trimmed = reason.trim();
    const dates = wanted.filter((d) => !isTaken(d));
    const add = dates.filter((d) => !before.includes(d));
    setBusy(true);
    try {
      await api.saveUnavailability(ministryId, who, {
        add,
        update: trimmed === (editing?.reason ?? '') ? [] : dates.filter((d) => before.includes(d)),
        remove: before.filter((d) => !dates.includes(d)),
        reason: trimmed,
        ...(isSelf ? {} : { createdBy: memberId }),
      });
      onSaved(dates, who);
    } catch (error) {
      setBusy(false);
      onFailed?.();
      if (!editing && isPermissionDenied(error)) {
        // A data já existe (registrada em outro aparelho): vira duplicata no campo.
        failStart(MESSAGES.dateTaken);
      } else {
        setServerError(editing ? EDIT_FALLBACK : CREATE_FALLBACK);
      }
    }
  }

  const assigned = onDates.filter(
    (s) => duties?.busy.has(`${who}_${s.date}`) || teamBusy.has(`${who}_${s.id}`),
  );
  const titles = [...new Set((assigned.length > 0 ? assigned : onDates).map((s) => s.title))];
  const notices = [
    taken.length > 0 &&
      (taken.length === wanted.length
        ? isPeriod
          ? MESSAGES.allTaken
          : MESSAGES.dateTaken
        : `${taken.length === 1 ? 'Um dia já está registrado e continua' : `${taken.length} dias já estão registrados e continuam`} como antes.`),
    titles.length > 0 &&
      (assigned.length > 0
        ? isSelf
          ? `Você está na escala: ${titles.join(', ')}. Avise quem cuida da escala.`
          : `${whoName} está na escala: ${titles.join(', ')}.`
        : `Há escala ${isPeriod ? 'nesse período' : 'nesse dia'}: ${titles.join(', ')}.`),
  ].filter((notice) => notice !== false);

  function changeDate(set: (value: string) => void) {
    return (value: string) => {
      set(value);
      clearDateErrors();
    };
  }

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${base}-title`}
        className="sheet passo-dados"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <div className="indisp-folha-topo">
          <h2 id={`${base}-title`} className="sheet-title">
            {editing ? 'Editar indisponibilidade' : 'Nova indisponibilidade'}
          </h2>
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
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          {others.length > 0 && !editing ? (
            <div className="field">
              <label htmlFor={`${base}-who`}>Pessoa</label>
              <select
                id={`${base}-who`}
                className="input"
                value={who}
                onChange={(e) => {
                  setWho(e.target.value);
                  clearDateErrors();
                }}
                disabled={busy}
              >
                <option value={memberId}>{memberName} (você)</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="indisp-pessoa">
              <PersonAvatar name={whoName} tone="voz" />
              <span className="indisp-pessoa-nome">{whoName}</span>
              {isSelf && <span className="pill pill-amber">Você</span>}
            </div>
          )}

          <div role="group" aria-label="Dia único ou período" className="indisp-modo">
            {[false, true].map((period) => (
              <button
                key={String(period)}
                type="button"
                aria-pressed={isPeriod === period}
                disabled={busy}
                onClick={() => {
                  setIsPeriod(period);
                  clearDateErrors();
                }}
              >
                {period ? 'Período' : 'Dia único'}
              </button>
            ))}
          </div>
          <div className={isPeriod ? 'passo-dia-hora' : undefined}>
            <DateField
              label={isPeriod ? 'De' : 'Data'}
              inputRef={startRef}
              value={start}
              onChange={changeDate(setStart)}
              error={startError}
              disabled={busy}
            />
            {isPeriod && (
              <DateField
                label="Até"
                inputRef={endRef}
                value={end}
                min={start || undefined}
                onChange={changeDate(setEnd)}
                error={endError}
                disabled={busy}
              />
            )}
          </div>
          <div role="status" className="indisp-avisos">
            {notices.map((notice) => (
              <p key={notice} className="escala-aviso">
                {notice}
              </p>
            ))}
          </div>

          <div className="field">
            <label htmlFor={`${base}-reason`}>Motivo (opcional)</label>
            {/* Sem maxLength: o erro aparece no campo em vez de cortar a digitação. */}
            <input
              id={`${base}-reason`}
              ref={reasonRef}
              className="input"
              value={reason}
              placeholder="Ex.: viagem, trabalho, saúde…"
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError(null);
              }}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `${base}-reason-error` : undefined}
              disabled={busy}
            />
            {reasonError && (
              <p id={`${base}-reason-error`} className="field-error">
                {reasonError}
              </p>
            )}
            <QuickPicks
              label="Sugestões"
              picks={REASON_PICKS}
              value={reason.trim()}
              onPick={(pick) => {
                setReason(pick === reason.trim() ? '' : pick);
                setReasonError(null);
              }}
            />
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
              {editing ? 'Salvar' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DateField({
  label,
  inputRef,
  value,
  min,
  onChange,
  error,
  disabled,
}: {
  label: string;
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  min?: string;
  onChange: (value: string) => void;
  error: string | null;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={inputRef}
        type="date"
        className="input"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        disabled={disabled}
      />
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
