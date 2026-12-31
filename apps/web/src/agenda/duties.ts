import type { AgendaApi } from './agendaApi';
import type { Schedule } from './types';

/** O que a escala diz sobre as datas de indisponibilidade, de hoje em diante. */
export interface Duties {
  schedules: Schedule[];
  /** `memberId_date` de quem está escalado e não marcou ausência. */
  busy: ReadonlySet<string>;
  /** Alguma equipe não carregou: pode faltar gente em `busy`. */
  partial: boolean;
}

/** `teamDates`: datas em que o admin precisa saber quem da equipe está escalado. */
export async function loadDuties(
  api: AgendaApi,
  ministryId: string,
  memberId: string,
  today: string,
  teamDates: ReadonlySet<string>,
): Promise<Duties> {
  const [all, mine] = await Promise.all([
    api.listSchedules(ministryId),
    api.listMyAssignments(ministryId, memberId, today),
  ]);
  const schedules = all.filter((s) => s.date >= today);
  const dateOf = new Map(schedules.map((s) => [s.id, s.date]));
  const teams = await Promise.allSettled(
    schedules
      .filter((s) => teamDates.has(s.date))
      .map(async (s) =>
        (await api.listAssignments(ministryId, s.id)).map((a) => ({ ...a, scheduleId: s.id })),
      ),
  );
  const busy = new Set<string>();
  for (const { memberId: who, scheduleId, status } of [
    ...mine,
    ...teams.flatMap((t) => (t.status === 'fulfilled' ? t.value : [])),
  ]) {
    const date = dateOf.get(scheduleId);
    if (date !== undefined && status !== 'absent') busy.add(`${who}_${date}`);
  }
  return { schedules, busy, partial: teams.some((t) => t.status === 'rejected') };
}
