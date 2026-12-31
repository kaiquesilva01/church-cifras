import type { AgendaApi } from './agendaApi';
import type { AssignmentPair } from './assignments';
import { compareSchedules } from './schedules';
import type { Schedule } from './types';

/** Escalas sem ninguém não servem de modelo; olhar poucas limita as leituras. */
const MAX_LOOKED = 5;

export interface LastTeam {
  schedule: Schedule;
  pairs: AssignmentPair[];
}

/** A equipe da escala mais recente antes de `when` que tem alguém; `null` se não achar. */
export async function lastTeam(
  api: Pick<AgendaApi, 'listSchedules' | 'listAssignments'>,
  ministryId: string,
  when: Pick<Schedule, 'date' | 'time'>,
): Promise<LastTeam | null> {
  const before = (await api.listSchedules(ministryId))
    .filter((s) => s.date < when.date || (s.date === when.date && s.time < when.time))
    .sort(compareSchedules)
    .reverse()
    .slice(0, MAX_LOOKED);
  for (const schedule of before) {
    const team = await api.listAssignments(ministryId, schedule.id);
    if (team.length > 0) {
      return { schedule, pairs: team.map(({ memberId, roleId }) => ({ memberId, roleId })) };
    }
  }
  return null;
}
