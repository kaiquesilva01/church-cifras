import type { Schedule } from './types';

/** Mesmo limite da Rule `title.size() <= 80` (code points, não unidades UTF-16). */
export const SCHEDULE_TITLE_MAX = 80;

export type ScheduleTitleError = 'empty' | 'too-long';

export function checkScheduleTitle(title: string): ScheduleTitleError | null {
  const trimmed = title.trim();
  if (trimmed === '') return 'empty';
  return Array.from(trimmed).length > SCHEDULE_TITLE_MAX ? 'too-long' : null;
}

export function checkScheduleDate(date: string): 'empty' | null {
  return date === '' ? 'empty' : null;
}

export function checkScheduleTime(time: string): 'empty' | null {
  return time === '' ? 'empty' : null;
}

/** Ordem da Agenda: data crescente e, no mesmo dia, horário crescente (`YYYY-MM-DD HH:mm` ordena como texto). */
export function compareSchedules(
  a: Pick<Schedule, 'date' | 'time'>,
  b: Pick<Schedule, 'date' | 'time'>,
): number {
  const ka = `${a.date} ${a.time}`;
  const kb = `${b.date} ${b.time}`;
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  return 0;
}
