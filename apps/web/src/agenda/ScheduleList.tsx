import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import type { Schedule } from './types';

/** Cartão de uma escala: só leitura, sem link (a tela de detalhe é da #198). Repertório fixo até a #198. */
export function ScheduleCard({ schedule }: { schedule: Schedule }) {
  const { day, month } = dayMonthLabel(schedule.date);
  return (
    <li className="agenda-card">
      <time className="agenda-card-date" dateTime={schedule.date}>
        <span className="agenda-card-day">{day}</span>
        <span className="agenda-card-month">{month}</span>
      </time>
      <div className="agenda-card-body">
        <p className="agenda-card-title">{schedule.title}</p>
        <p className="agenda-card-meta">{`${weekdayName(schedule.date)} · ${schedule.time}`}</p>
        <p className="agenda-card-repertorio">Sem repertório</p>
      </div>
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
