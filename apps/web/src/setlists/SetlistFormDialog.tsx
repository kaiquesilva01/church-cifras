import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useAgendaScope } from '../agenda/AgendaContext';
import { CalendarIcon, ClockIcon } from '../agenda/icons';
import { NovaEscalaSheet } from '../agenda/NovaEscalaSheet';
import { shortDate } from '../agenda/scheduleDate';
import { compareSchedules } from '../agenda/schedules';
import { useScrollLock } from '../ui/useScrollLock';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { defaultCultoDate, defaultLabel, isTooOld, todayLocal } from './dates';
import {
  describeRehearsal,
  isRehearsalDayInWindow,
  isValidHour,
  rehearsalInstant,
  rehearsalParts,
  rehearsalWindow,
} from './rehearsal';
import { BellIcon } from './icons';
import { ScheduleField, type ScheduleOption } from './ScheduleField';
import { LABEL_MAX } from './types';

export interface SetlistFormValue {
  date: string;
  label: string;
  rehearsalAt: Date | null;
  /** `null` sem escala. Ausente quando não há o que mudar na escala gravada (sem o campo, ou edição que não mexeu nele). */
  scheduleId?: string | null;
}

export interface SetlistFormDialogProps {
  mode: 'create' | 'edit' | 'duplicate';
  initial?: { date: string; label: string; rehearsalAt?: Date; scheduleId?: string };
  /** Aberto de dentro da escala: já ligado a ela, sem escolha. */
  schedule?: ScheduleOption;
  busy: boolean;
  error: string | null;
  /** Membro em repertório realizado: a data aparece, mas não muda (só o admin muda). */
  dateLocked?: boolean;
  /** Dia de hoje em Brasília (YYYY-MM-DD), o mesmo da página. Sem ele, usa o relógio ao montar. */
  today?: string;
  onSave: (value: SetlistFormValue) => void;
  onCancel: () => void;
}

const TITLES = {
  create: 'Novo repertório',
  edit: 'Editar repertório',
  duplicate: 'Duplicar repertório',
} as const;

const PARTIAL_MSG = 'Para ter ensaio, preencha o dia e a hora; ou limpe os dois.';
const WINDOW_MSG = 'O ensaio precisa ser entre 7 dias antes do culto e o próprio dia do culto.';

const REMINDERS_MSG = 'Lembretes automáticos na véspera, no dia e 1 hora antes.';

function missingMessage(hasDay: boolean, hasHour: boolean): string {
  if (hasDay) return 'Informe a hora do ensaio.';
  if (hasHour) return 'Informe o dia do ensaio.';
  return 'Informe o dia e a hora do ensaio.';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const labelFrom = (title: string) => title.slice(0, LABEL_MAX).trim();
const noop = () => undefined;

function isValidDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

interface FormSheetProps {
  title: string;
  busy: boolean;
  opener: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A casca da folha. É um componente à parte para o foco e o Esc saírem de cena com ela enquanto a
 * Nova escala está aberta. O toque no scrim não fecha: perderia o que já foi preenchido.
 */
function FormSheet({ title, busy, opener, onClose, children }: FormSheetProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useFocusTrap(rootRef, { onEscape: onClose, busy, opener });
  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="setlist-form-title"
        className="sheet rep-folha"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <div className="rep-topo">
          <h2 id="setlist-form-title" className="sheet-title">
            {title}
          </h2>
          <button
            type="button"
            className="dialog-close"
            aria-label="Fechar"
            disabled={busy}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Folha do repertório: cabeçalho e rodapé fixos, só os campos rolam. */
export function SetlistFormDialog({
  mode,
  initial,
  schedule,
  busy,
  error,
  dateLocked = false,
  today: todayFromPage,
  onSave,
  onCancel,
}: SetlistFormDialogProps) {
  // Aqui, e não na casca: o fundo segue preso enquanto a Nova escala toma o lugar da folha.
  useScrollLock();
  const [mountedToday] = useState(() => todayLocal(new Date()));
  const today = todayFromPage ?? mountedToday;
  const [date, setDate] = useState(
    () => schedule?.date ?? initial?.date ?? defaultCultoDate(today),
  );
  const [label, setLabel] = useState(
    () => initial?.label ?? (schedule ? labelFrom(schedule.title) : defaultLabel(date)),
  );
  // With initial values the label is already the user's; otherwise it tracks the date.
  const [labelEdited, setLabelEdited] = useState(initial !== undefined);
  const [rehearsalDay, setRehearsalDay] = useState(() =>
    initial?.rehearsalAt ? rehearsalParts(initial.rehearsalAt).day : '',
  );
  const [rehearsalHour, setRehearsalHour] = useState(() =>
    initial?.rehearsalAt ? rehearsalParts(initial.rehearsalAt).hour : '',
  );
  // O Dia acompanha a data do culto: era igual a ela ou foi preenchido automaticamente.
  // Fica de pé mesmo com a data momentaneamente vazia (digitação no type="date").
  const [dayFollows, setDayFollows] = useState(() =>
    initial?.rehearsalAt ? rehearsalParts(initial.rehearsalAt).day === initial.date : false,
  );
  const dayInputRef = useRef<HTMLInputElement>(null);
  const hourInputRef = useRef<HTMLInputElement>(null);
  // Repertório novo nasce com ensaio; a edição segue opcional, para os que foram gravados sem ele.
  const rehearsalRequired = mode !== 'edit';
  // A falta do ensaio só vira erro depois de tentar salvar.
  const [triedToSave, setTriedToSave] = useState(false);
  const agenda = useAgendaScope();
  const [scheduleId, setScheduleId] = useState(schedule?.id ?? initial?.scheduleId ?? null);
  const [schedules, setSchedules] = useState<ScheduleOption[] | null>(null);
  const [schedulesError, setSchedulesError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [creatingSchedule, setCreatingSchedule] = useState(false);
  const backFromSchedule = useRef(false);
  // A folha sai da tela enquanto a escala é criada: quem o abriu é guardado aqui, na primeira vez.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  const choosing = agenda !== null && schedule === undefined;
  useEffect(() => {
    if (!choosing || !agenda) return;
    let active = true;
    agenda.api.listSchedules(agenda.ministryId).then(
      (list) => {
        if (active) setSchedules(list);
      },
      () => {
        if (active) setSchedulesError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [agenda, choosing, attempt]);

  // Na volta da criação da escala, o foco vai para o campo: o leitor de tela diz qual ficou escolhida.
  useEffect(() => {
    if (creatingSchedule || !backFromSchedule.current) return;
    backFromSchedule.current = false;
    document.getElementById('setlist-schedule')?.focus();
  }, [creatingSchedule]);

  const closeNewSchedule = (): void => {
    backFromSchedule.current = true;
    setCreatingSchedule(false);
  };

  // Na edição só vai se mudou: outra pessoa pode ter ligado a escala com o formulário aberto.
  const sendsSchedule =
    (choosing || schedule !== undefined) &&
    (mode !== 'edit' || scheduleId !== (initial?.scheduleId ?? null));

  // As Rules exigem repertório e escala no mesmo dia: com escala, a data é a dela.
  const dateFixed = dateLocked || scheduleId !== null;

  const dateValid = isValidDate(date);
  // Data já salva que não mudou não é barrada pela regra dos 29 dias (ex.: repertório realizado).
  const dateUnchanged = mode === 'edit' && initial?.date === date;
  const tooOld = dateValid && !dateUnchanged && isTooOld(date, today);
  const trimmed = label.trim();
  const labelValid = trimmed.length > 0 && trimmed.length <= LABEL_MAX;
  const hasDay = rehearsalDay !== '';
  const hasHour = rehearsalHour !== '';
  const range = dateValid ? rehearsalWindow(date) : null;
  // Par incompleto avisa por status (leitor de tela não interrompe ao escolher só o dia);
  // janela fora do intervalo é erro de verdade e segue como alert.
  // Sem culto válido não há janela nem par a cobrar: o erro da data já basta.
  const partialRehearsal = !rehearsalRequired && dateValid && hasDay !== hasHour;
  const missingRehearsal = rehearsalRequired && !(hasDay && hasHour);
  const windowError =
    !partialRehearsal && dateValid && hasDay && !isRehearsalDayInWindow(rehearsalDay, date);
  const canSave =
    dateValid &&
    !tooOld &&
    labelValid &&
    !partialRehearsal &&
    !windowError &&
    (!hasHour || isValidHour(rehearsalHour));
  const missingError = missingRehearsal && triedToSave && !windowError;
  const rehearsalAt =
    dateValid && hasDay && isValidHour(rehearsalHour) && !windowError
      ? rehearsalInstant(rehearsalDay, rehearsalHour)
      : null;
  const rehearsalText = rehearsalAt && describeRehearsal(rehearsalAt, new Date());
  const summary =
    rehearsalText &&
    (rehearsalText.past
      ? `${rehearsalText.text}.`
      : `${rehearsalText.text}, com lembretes para quem ativou os avisos.`);

  const changeDate = (value: string): void => {
    // Campo travado (readOnly) não muda por evento algum; o React volta ao valor salvo.
    if (dateFixed) return;
    applyDate(value);
  };

  const applyDate = (value: string): void => {
    // Data vazia (digitação) não move o Dia: ele só se move para datas válidas.
    if (dayFollows && isValidDate(value)) setRehearsalDay(value);
    setDate(value);
    if (!labelEdited && isValidDate(value)) setLabel(defaultLabel(value));
  };

  const chooseSchedule = (chosen: ScheduleOption | null): void => {
    setScheduleId(chosen?.id ?? null);
    if (chosen) applyDate(chosen.date);
    if (!labelEdited) setLabel(chosen ? labelFrom(chosen.title) : defaultLabel(date));
  };

  const changeDay = (value: string): void => {
    setDayFollows(value !== '' && value === date);
    setRehearsalDay(value);
  };

  const changeHour = (value: string): void => {
    // Escolher a hora sem dia põe o dia da data do culto.
    if (value !== '' && !hasDay && dateValid) {
      setRehearsalDay(date);
      setDayFollows(true);
    }
    setRehearsalHour(value);
  };

  const clearRehearsal = (): void => {
    setRehearsalDay('');
    setRehearsalHour('');
    setDayFollows(false);
    // O Limpar some; o foco volta ao campo Dia, como o × do campo de busca.
    dayInputRef.current?.focus();
  };

  const rehearsalInvalid = partialRehearsal || windowError;
  const describedBy = [
    'setlist-rehearsal-help',
    ...(partialRehearsal ? ['setlist-rehearsal-status'] : []),
    ...(windowError || missingError ? ['setlist-rehearsal-err'] : []),
  ].join(' ');

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!canSave) return;
    if (missingRehearsal) {
      setTriedToSave(true);
      (hasDay ? hourInputRef : dayInputRef).current?.focus();
      return;
    }
    onSave({
      date,
      label: trimmed,
      rehearsalAt,
      ...(sendsSchedule ? { scheduleId } : {}),
    });
  };

  if (creatingSchedule && agenda) {
    return (
      <NovaEscalaSheet
        api={agenda.api}
        ministryId={agenda.ministryId}
        createdBy={agenda.userId}
        returnTo={null}
        initialDate={dateValid ? date : ''}
        onClose={closeNewSchedule}
        onCreated={noop}
        onOpen={noop}
        onDone={(created) => {
          setSchedules((prev) => [...(prev ?? []), created].sort(compareSchedules));
          chooseSchedule(created);
          // Relê a lista: com Replicar no mês, nasceram também as outras datas.
          setAttempt((n) => n + 1);
          closeNewSchedule();
        }}
      />
    );
  }

  return (
    <FormSheet title={TITLES[mode]} busy={busy} opener={opener} onClose={onCancel}>
      <form className="rep-form" noValidate onSubmit={submit}>
        <div className="rep-corpo">
          {schedule && (
            <p className="setlist-escala-fixa">
              <strong>Escala:</strong> {schedule.title} · {shortDate(schedule.date)} ·{' '}
              {schedule.time}
            </p>
          )}
          {choosing && (
            <ScheduleField
              schedules={schedules}
              loadError={schedulesError}
              onRetry={() => {
                setSchedulesError(false);
                setAttempt((n) => n + 1);
              }}
              value={scheduleId}
              today={today}
              onlyDate={dateLocked ? date : undefined}
              disabled={busy}
              onChange={chooseSchedule}
              onNew={agenda.isAdmin && !dateLocked ? () => setCreatingSchedule(true) : undefined}
            />
          )}
          <div className="field">
            <label htmlFor="setlist-date">Data</label>
            <div className="rep-controle">
              <input
                id="setlist-date"
                type="date"
                className="input"
                value={date}
                // readOnly, e não disabled: o campo segue focável, então o apoio (aria-describedby)
                // é lido ao chegar nele. Um campo desabilitado sai da ordem de Tab e some do leitor.
                readOnly={dateFixed}
                disabled={busy}
                aria-invalid={tooOld ? true : undefined}
                aria-describedby={
                  [dateFixed && 'setlist-date-help', tooOld && 'setlist-date-err']
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                onChange={(e) => changeDate(e.target.value)}
              />
              <CalendarIcon />
            </div>
            {dateFixed && (
              <p id="setlist-date-help" className="field-help">
                {dateLocked
                  ? 'Repertório realizado: só o admin muda a data'
                  : 'A data é a mesma da escala.'}
              </p>
            )}
            {tooOld && (
              <p id="setlist-date-err" role="alert" className="field-error">
                Essa data é antiga demais: o repertório já expiraria.
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="setlist-label">Rótulo</label>
            <input
              id="setlist-label"
              className="input"
              value={label}
              maxLength={LABEL_MAX}
              placeholder="Ex.: Culto, Domingo manhã"
              disabled={busy}
              onChange={(e) => {
                setLabel(e.target.value);
                setLabelEdited(true);
              }}
            />
          </div>
          <fieldset
            className={
              rehearsalInvalid || missingError ? 'rep-ensaio rep-ensaio--erro' : 'rep-ensaio'
            }
            disabled={busy}
          >
            <legend className="sr-only">
              {rehearsalRequired ? 'Ensaio (obrigatório)' : 'Ensaio (opcional)'}
            </legend>
            <div className="rep-ensaio-topo">
              <span className="rep-ensaio-titulo" aria-hidden="true">
                <span className="rep-ensaio-icone">
                  <CalendarIcon />
                </span>
                Ensaio
              </span>
              {rehearsalRequired || !(hasDay || hasHour) ? (
                <span
                  className={rehearsalRequired ? 'rep-selo rep-selo--obrigatorio' : 'rep-selo'}
                  aria-hidden="true"
                >
                  {rehearsalRequired ? 'Obrigatório' : 'Opcional'}
                </span>
              ) : (
                <button
                  type="button"
                  className="rep-acao"
                  aria-label="Limpar dia e hora do ensaio"
                  onClick={clearRehearsal}
                >
                  Limpar
                </button>
              )}
            </div>
            <div className="rehearsal-row">
              <div>
                <label htmlFor="setlist-rehearsal-day">Dia</label>
                <div className="rep-controle">
                  <input
                    ref={dayInputRef}
                    id="setlist-rehearsal-day"
                    type="date"
                    className="input"
                    value={rehearsalDay}
                    min={range?.first}
                    max={range?.last}
                    required={rehearsalRequired}
                    aria-invalid={rehearsalInvalid || (missingError && !hasDay) || undefined}
                    aria-describedby={describedBy}
                    onChange={(e) => changeDay(e.target.value)}
                  />
                  <CalendarIcon />
                </div>
              </div>
              <div>
                <label htmlFor="setlist-rehearsal-hour">Hora</label>
                <div className="rep-controle">
                  <input
                    ref={hourInputRef}
                    id="setlist-rehearsal-hour"
                    type="time"
                    className="input"
                    value={rehearsalHour}
                    required={rehearsalRequired}
                    aria-invalid={rehearsalInvalid || (missingError && !hasHour) || undefined}
                    aria-describedby={describedBy}
                    onChange={(e) => changeHour(e.target.value)}
                  />
                  <ClockIcon />
                </div>
              </div>
            </div>
            {/*
                Sempre montada: a região de status precisa existir antes de o aviso entrar.
                Vazia não ocupa espaço: a margem de field-error só vale com o aviso.
              */}
            <p
              id="setlist-rehearsal-status"
              role="status"
              aria-live="polite"
              className={partialRehearsal ? 'field-error' : undefined}
              style={partialRehearsal ? undefined : { margin: 0 }}
            >
              {partialRehearsal ? PARTIAL_MSG : ''}
            </p>
            {(windowError || missingError) && (
              <p id="setlist-rehearsal-err" role="alert" className="field-error">
                {windowError ? WINDOW_MSG : missingMessage(hasDay, hasHour)}
              </p>
            )}
            <div className={summary ? 'rep-lembrete rep-lembrete--pronto' : 'rep-lembrete'}>
              <BellIcon />
              <p id="setlist-rehearsal-help">{summary ?? REMINDERS_MSG}</p>
            </div>
          </fieldset>
        </div>
        <div className="rep-rodape">
          {error && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          <div className="sheet-actions rep-acoes">
            <button type="button" className="btn" disabled={busy} onClick={onCancel}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy || !canSave}>
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </FormSheet>
  );
}
