import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CHEVRON } from '../ui/menuIcons';
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import { countLabel, type PresenceCounts } from './presence';
import { PRESENCE_PILL } from './PresenceBadge';
import type { AssignmentStatus, Schedule } from './types';

/** Miolo do cartão (dentro de `.agenda-card`): data, título que abre a escala, dia e horário. */
export function ScheduleSummary({
  schedule,
  children,
}: {
  schedule: Schedule;
  children?: ReactNode;
}) {
  const { day, month } = dayMonthLabel(schedule.date);
  const base = useId();
  return (
    <>
      <time id={`${base}-date`} className="agenda-card-date" dateTime={schedule.date}>
        <span className="agenda-card-day">{day}</span>{' '}
        <span className="agenda-card-month">{month}</span>
      </time>
      <div className="agenda-card-body">
        <p className="agenda-card-title">
          <Link
            to={`/agenda/${schedule.id}`}
            className="agenda-card-link stretched-link"
            aria-describedby={`${base}-date ${base}-meta`}
          >
            {schedule.title}
          </Link>
        </p>
        <p
          id={`${base}-meta`}
          className="agenda-card-meta"
        >{`${weekdayName(schedule.date)} · ${schedule.time}`}</p>
        {children}
      </div>
      <span className="agenda-card-chevron">{CHEVRON}</span>
    </>
  );
}

/** Ausentes só quando há algum; escala sem ninguém não mostra contagem. */
function PresenceCount({ counts }: { counts: PresenceCounts }) {
  const shown: AssignmentStatus[] = ['confirmed', 'pending'];
  if (counts.absent > 0) shown.push('absent');
  if (counts.confirmed + counts.pending + counts.absent === 0) return null;
  return (
    <ul className="agenda-card-presenca" aria-label="Presença">
      {shown.map((status) => (
        <li key={status} className={PRESENCE_PILL[status]}>
          {countLabel(status, counts[status])}
        </li>
      ))}
    </ul>
  );
}

/** Cartão de uma escala: inteiro clicável, abre a equipe. Repertório fixo até a #200. */
export function ScheduleCard({
  schedule,
  counts,
}: {
  schedule: Schedule;
  counts?: PresenceCounts;
}) {
  return (
    <li className="agenda-card">
      <ScheduleSummary schedule={schedule}>
        <p className="agenda-card-repertorio">Sem repertório</p>
        {counts && <PresenceCount counts={counts} />}
      </ScheduleSummary>
    </li>
  );
}

export function ScheduleList({
  schedules,
  counts,
}: {
  schedules: readonly Schedule[];
  /** Presença por id de escala; sem entrada, o cartão não mostra contagem. */
  counts?: ReadonlyMap<string, PresenceCounts>;
}) {
  return (
    <ul className="agenda-list">
      {schedules.map((schedule) => (
        <ScheduleCard key={schedule.id} schedule={schedule} counts={counts?.get(schedule.id)} />
      ))}
    </ul>
  );
}
