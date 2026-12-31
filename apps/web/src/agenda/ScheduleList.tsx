import { useId } from 'react';
import { Link } from 'react-router';
import { CHEVRON } from '../ui/menuIcons';
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import type { Schedule } from './types';

/** Cartão de uma escala: inteiro clicável, abre a equipe. Repertório fixo até a #200. */
export function ScheduleCard({ schedule }: { schedule: Schedule }) {
  const { day, month } = dayMonthLabel(schedule.date);
  const base = useId();
  return (
    <li className="agenda-card">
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
        <p className="agenda-card-repertorio">Sem repertório</p>
      </div>
      <span className="agenda-card-chevron">{CHEVRON}</span>
    </li>
  );
}

export function ScheduleList({ schedules }: { schedules: readonly Schedule[] }) {
  return (
    <ul className="agenda-list">
      {schedules.map((schedule) => (
        <ScheduleCard key={schedule.id} schedule={schedule} />
      ))}
    </ul>
  );
}
