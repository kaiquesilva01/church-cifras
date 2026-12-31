const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "Segunda, 17 Nov": the small line above a screen title. */
export function dayEyebrow(date: Date): string {
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** `YYYY-MM-DD` → Date local, montado com partes (sem `new Date('YYYY-MM-DD')`, que lê como UTC). */
function localDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** `2026-12-21` → 1 (domingo é 0). */
export function weekdayIndex(date: string): number {
  return localDate(date).getDay();
}

/** `2026-12-21` → `Segunda` (como a Início: capitalizado, sem "-feira"). */
export function weekdayName(date: string): string {
  return WEEKDAYS[weekdayIndex(date)] as string;
}

/** `2026-12-21` → `{ day: '21', month: 'Dez' }`, para o bloco de data do cartão da escala. */
export function dayMonthLabel(date: string): { day: string; month: string } {
  const d = localDate(date);
  return { day: String(d.getDate()), month: MONTHS[d.getMonth()] as string };
}
