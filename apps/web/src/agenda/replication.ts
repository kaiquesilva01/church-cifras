import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import type { AgendaApi } from './agendaApi';
import type { AssignmentPair } from './assignments';

/** Uma das datas replicadas: quem serve nela e quem ficou fora por estar indisponível. */
export interface Occurrence {
  date: string;
  pairs: AssignmentPair[];
  /** Ids das pessoas, na ordem da equipe. */
  skipped: string[];
}

/** As datas seguintes do mesmo dia da semana, até o fim do mês de `date` (YYYY-MM-DD). */
export function repeatDates(date: string): string[] {
  if (date === '') return [];
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(year, month, 0).getDate();
  const dates: string[] = [];
  for (let next = day + 7; next <= lastDay; next += 7) {
    dates.push(`${date.slice(0, -2)}${String(next).padStart(2, '0')}`);
  }
  return dates;
}

/** `Replicar para todos os domingos deste mês`. */
export function repeatLabel(date: string): string {
  const weekday = weekdayName(date).toLowerCase();
  const all = weekday === 'domingo' || weekday === 'sábado' ? 'todos os' : 'todas as';
  return `Replicar para ${all} ${weekday}s deste mês`;
}

/** `17, 24 e 31 jan`, para datas do mesmo mês. */
export function datesSummary(dates: readonly string[]): string {
  const labels = dates.map(dayMonthLabel);
  const days = labels.map(({ day }) => day);
  const last = days.pop();
  const month = labels[0]?.month.toLowerCase();
  return `${days.length > 0 ? `${days.join(', ')} e ` : ''}${last} ${month}`;
}

/** Em cada data, a equipe sem quem não pode nela. `awayOn`: quem está indisponível, por data. */
export function occurrencesFor(
  pairs: readonly AssignmentPair[],
  awayOn: ReadonlyMap<string, ReadonlySet<string>>,
): Occurrence[] {
  return [...awayOn].map(([date, away]) => ({
    date,
    pairs: pairs.filter((p) => !away.has(p.memberId)),
    skipped: [...new Set(pairs.map((p) => p.memberId))].filter((id) => away.has(id)),
  }));
}

/** A criação falhou no meio e nem tudo pôde ser desfeito: `dates` ficaram criadas. */
export class ReplicationLeftoverError extends Error {
  constructor(
    readonly dates: string[],
    cause: unknown,
  ) {
    super('replication-leftover', { cause });
    this.name = 'ReplicationLeftoverError';
  }
}

/** Uma escala independente por data, todas ou nenhuma. Devolve o id da primeira. */
export async function createReplicated(
  api: Pick<AgendaApi, 'createScheduleWithAssignments' | 'deleteSchedule'>,
  ministryId: string,
  schedule: { title: string; time: string; createdBy: string },
  items: readonly { date: string; pairs: readonly AssignmentPair[] }[],
): Promise<string> {
  const done: { id: string; date: string }[] = [];
  try {
    // Uma por vez: ao falhar, o que há para desfazer é exatamente o que está em `done`.
    for (const { date, pairs } of items) {
      const id = await api.createScheduleWithAssignments(ministryId, { ...schedule, date }, pairs);
      done.push({ id, date });
    }
  } catch (error) {
    const undone = await Promise.allSettled(
      done.map(({ id }) => api.deleteSchedule(ministryId, id)),
    );
    const left = done.filter((_, i) => undone[i]?.status === 'rejected').map(({ date }) => date);
    throw left.length > 0 ? new ReplicationLeftoverError(left, error) : error;
  }
  return done[0]!.id;
}
