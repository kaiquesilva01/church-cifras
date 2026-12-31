import type { Setlist } from '../setlists/types';

/** Repertórios ligados à escala. */
export const setlistsOf = (setlists: readonly Setlist[], scheduleId: string): Setlist[] =>
  setlists.filter((s) => s.scheduleId === scheduleId);

/** Repertórios do mesmo dia que ainda não têm escala. */
export const looseSetlistsOn = (setlists: readonly Setlist[], date: string): Setlist[] =>
  setlists.filter((s) => s.scheduleId === undefined && s.date === date);

/** Texto do cartão: `5 louvores`, somando os repertórios da escala. */
export function repertoireLabel(linked: readonly Setlist[]): string {
  if (linked.length === 0) return 'Sem repertório';
  const n = linked.reduce((sum, s) => sum + s.items.length, 0);
  if (n === 0) return 'Repertório sem louvores';
  return n === 1 ? '1 louvor' : `${n} louvores`;
}
