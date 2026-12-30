/** Mesmo limite da Rule `data.reason.size() <= 120`. */
export const UNAVAILABILITY_REASON_MAX = 120;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Abreviações fixas (não `Intl`), para o rótulo não variar entre navegadores. */
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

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

/** `YYYY-MM-DD` → `seg · 21/12/2026`. Dia da semana por `Date.UTC`, sem fuso local. */
export function formatUnavailabilityDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${WEEKDAYS_SHORT[weekday]} · ${dd}/${mm}/${y}`;
}
