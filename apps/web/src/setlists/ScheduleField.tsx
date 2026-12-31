import { shortDate } from '../agenda/scheduleDate';
import type { Schedule } from '../agenda/types';
import { isTooOld } from './dates';
import { UpDownIcon } from './icons';

export type ScheduleOption = Pick<Schedule, 'id' | 'title' | 'date' | 'time'>;

const optionLabel = ({ title, date, time }: ScheduleOption) =>
  `${shortDate(date)} · ${time} · ${title}`;

export interface ScheduleFieldProps {
  /** `null` enquanto carrega. */
  schedules: readonly ScheduleOption[] | null;
  loadError: boolean;
  onRetry: () => void;
  value: string | null;
  today: string;
  /** Data que não pode mudar: só as escalas desse dia servem. */
  onlyDate?: string;
  disabled: boolean;
  onChange: (schedule: ScheduleOption | null) => void;
  /** Só para quem pode criar escala. */
  onNew?: () => void;
}

/** Escala do repertório: as que vêm primeiro; depois as que já passaram, da mais recente para trás. */
export function ScheduleField({
  schedules,
  loadError,
  onRetry,
  value,
  today,
  onlyDate,
  disabled,
  onChange,
  onNew,
}: ScheduleFieldProps) {
  const usable = (schedules ?? []).filter(
    (s) =>
      s.id === value ||
      (!isTooOld(s.date, today) && (onlyDate === undefined || s.date === onlyDate)),
  );
  const next = usable.filter((s) => s.date >= today);
  const past = usable.filter((s) => s.date < today).reverse();
  const missing = value !== null && schedules !== null && !usable.some((s) => s.id === value);
  const help = loadError
    ? null
    : schedules === null
      ? 'Carregando as escalas…'
      : usable.length === 0 && !missing
        ? onNew
          ? 'Nenhuma escala para escolher.'
          : 'Nenhuma escala para escolher. Quem cria é o admin do ministério.'
        : null;
  return (
    <div className="field">
      <div className="rep-rotulo">
        <label htmlFor="setlist-schedule">Escala</label>
        {onNew && (
          // Com escala escolhida não há o que criar: primeiro volta a "Sem escala".
          <button
            type="button"
            className="rep-acao"
            disabled={disabled || value !== null}
            onClick={onNew}
          >
            + Nova escala
          </button>
        )}
      </div>
      <div className="rep-controle">
        <select
          id="setlist-schedule"
          className="input"
          value={value ?? ''}
          disabled={disabled || schedules === null}
          aria-describedby={help ? 'setlist-schedule-help' : undefined}
          onChange={(e) => onChange(usable.find((s) => s.id === e.target.value) ?? null)}
        >
          <option value="">Sem escala</option>
          {/* Carregando ou excluída: continua escolhida até a pessoa trocar. */}
          {value !== null && !usable.some((s) => s.id === value) && (
            <option value={value}>{missing ? 'Escala não encontrada' : 'Carregando…'}</option>
          )}
          {[...next, ...past].map((s) => (
            <option key={s.id} value={s.id}>
              {optionLabel(s)}
            </option>
          ))}
        </select>
        <UpDownIcon />
      </div>
      {help && (
        <p id="setlist-schedule-help" className="field-help">
          {help}
        </p>
      )}
      {loadError && (
        <p role="alert" className="field-error">
          Não foi possível carregar as escalas.{' '}
          <button type="button" className="btn" onClick={onRetry}>
            Tentar de novo
          </button>
        </p>
      )}
    </div>
  );
}
