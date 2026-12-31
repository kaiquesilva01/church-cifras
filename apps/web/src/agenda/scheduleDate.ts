import { dayMonthLabel, weekdayName } from '../ui/screenDate';

/** `Qui, 31 dez`, com o ano quando não é o atual. */
export function shortDate(date: string): string {
  const { day, month } = dayMonthLabel(date);
  const year = date.slice(0, 4);
  const base = `${weekdayName(date).slice(0, 3)}, ${day} ${month.toLowerCase()}`;
  return year === String(new Date().getFullYear()) ? base : `${base} ${year}`;
}
