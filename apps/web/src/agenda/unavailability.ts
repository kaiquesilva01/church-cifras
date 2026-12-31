import { shiftDate } from '../setlists/dates';
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import type { Unavailability } from './types';

/** Mesmo limite da Rule `data.reason.size() <= 120`. */
export const UNAVAILABILITY_REASON_MAX = 120;

/** Maior período de uma vez, ao registrar e em cada cartão. */
export const PERIOD_MAX_DAYS = 31;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Id do documento: `memberId_date`, o mesmo que a Rule confere. */
export function unavailabilityId(memberId: string, date: string): string {
  return `${memberId}_${date}`;
}

export type UnavailabilityDateError = 'empty' | 'invalid';

export function checkUnavailabilityDate(date: string): UnavailabilityDateError | null {
  if (date === '') return 'empty';
  return DATE_RE.test(date) ? null : 'invalid';
}

/** Conta code points (como `size()` na Rule), depois de aparar espaços. */
export function checkReason(reason: string): 'too-long' | null {
  return Array.from(reason.trim()).length > UNAVAILABILITY_REASON_MAX ? 'too-long' : null;
}

/** Dias seguidos da mesma pessoa, com o mesmo motivo e o mesmo autor, até `PERIOD_MAX_DAYS`: um cartão na tela. */
export interface UnavailabilityPeriod {
  memberId: string;
  /** Uid de quem registrou: a própria pessoa ou o admin. */
  createdBy: string;
  /** Em ordem, sem buraco; um dia só tem um item. */
  dates: string[];
  reason?: string;
}

/** Cada dia é um documento; o período é só como a tela mostra. */
export function groupPeriods(items: readonly Unavailability[]): UnavailabilityPeriod[] {
  const sorted = [...items].sort(
    (a, b) => a.memberId.localeCompare(b.memberId) || a.date.localeCompare(b.date),
  );
  const periods: UnavailabilityPeriod[] = [];
  for (const { memberId, createdBy, date, reason } of sorted) {
    const last = periods.at(-1);
    if (
      last &&
      last.memberId === memberId &&
      last.createdBy === createdBy &&
      last.reason === reason &&
      last.dates.length < PERIOD_MAX_DAYS &&
      shiftDate(endOf(last), 1) === date
    ) {
      last.dates.push(date);
    } else {
      periods.push({
        memberId,
        createdBy,
        dates: [date],
        ...(reason !== undefined ? { reason } : {}),
      });
    }
  }
  return periods;
}

export const startOf = (period: UnavailabilityPeriod) => period.dates[0] as string;
export const endOf = (period: UnavailabilityPeriod) => period.dates.at(-1) as string;

/** De hoje em diante primeiro, do mais próximo ao mais distante; depois os que já passaram. */
export function sortPeriods(
  periods: readonly UnavailabilityPeriod[],
  today: string,
): UnavailabilityPeriod[] {
  const past = (p: UnavailabilityPeriod) => endOf(p) < today;
  return [...periods].sort((a, b) => {
    if (past(a) !== past(b)) return past(a) ? 1 : -1;
    const order = startOf(a).localeCompare(startOf(b));
    return past(a) ? -order : order;
  });
}

/** Todos os dias de `from` a `to`; `null` se `to` vem antes ou passa do limite. */
export function datesBetween(from: string, to: string): string[] | null {
  if (to < from) return null;
  const dates = [from];
  while (dates.at(-1) !== to) {
    if (dates.length === PERIOD_MAX_DAYS) return null;
    dates.push(shiftDate(dates.at(-1) as string, 1));
  }
  return dates;
}

export function relativeLabel(period: UnavailabilityPeriod, today: string): string {
  if (endOf(period) < today) return 'Passou';
  const days = Math.round((Date.parse(startOf(period)) - Date.parse(today)) / 86_400_000);
  if (days <= 0) return 'Hoje';
  return days === 1 ? 'Amanhã' : `Em ${days} dias`;
}

/** `Qui, 31 dez 2026`, `3 – 5 jan 2027` ou `31 dez 2026 – 3 jan 2027`. */
export function periodLabel(period: UnavailabilityPeriod): string {
  const start = startOf(period);
  const end = endOf(period);
  const from = dayMonthLabel(start);
  const to = dayMonthLabel(end);
  const last = `${to.day} ${to.month.toLowerCase()} ${end.slice(0, 4)}`;
  if (start === end) return `${weekdayName(start).slice(0, 3)}, ${last}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${from.day} – ${last}`;
  const year = start.slice(0, 4) === end.slice(0, 4) ? '' : ` ${start.slice(0, 4)}`;
  return `${from.day} ${from.month.toLowerCase()}${year} – ${last}`;
}
