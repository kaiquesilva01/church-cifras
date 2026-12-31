import { dayMonthLabel } from '../ui/screenDate';
import type { AssignmentPair } from './assignments';
import type { AssignmentStatus, Schedule } from './types';

/** Atribuição com a presença, como as telas usam. */
export interface TeamEntry extends AssignmentPair {
  status: AssignmentStatus;
}

/** Atribuição da própria pessoa, de qualquer escala do ministério. */
export interface MyAssignment extends TeamEntry {
  scheduleId: string;
}

export type PresenceAnswer = Exclude<AssignmentStatus, 'pending'>;

export const PRESENCE_LABEL: Record<AssignmentStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  absent: 'Ausente',
};

/** Função e escala, com data e horário: o mesmo título se repete toda semana e até no mesmo dia. */
export function whereLabel(
  roleName: string,
  { title, date, time }: Pick<Schedule, 'title' | 'date' | 'time'>,
): string {
  const { day, month } = dayMonthLabel(date);
  return `${roleName}, ${title}, ${day} ${month}, ${time}`;
}

/**
 * Resposta que o servidor recusou porque a escala mudou. `now` é a presença que vale;
 * sem ela, a pessoa não está mais ali.
 */
export function refusedText(where: string, now?: AssignmentStatus): string {
  return now
    ? `Sua resposta em ${where} não foi salva: já havia outra, “${PRESENCE_LABEL[now]}”.`
    : `Sua resposta não foi salva: você não está mais em ${where}.`;
}

export type PresenceCounts = Record<AssignmentStatus, number>;

export function countPresence(entries: readonly Pick<TeamEntry, 'status'>[]): PresenceCounts {
  const counts: PresenceCounts = { pending: 0, confirmed: 0, absent: 0 };
  for (const { status } of entries) counts[status] += 1;
  return counts;
}

/** `2 confirmados`, `1 pendente`. */
export function countLabel(status: AssignmentStatus, count: number): string {
  return `${count} ${PRESENCE_LABEL[status].toLowerCase()}${count === 1 ? '' : 's'}`;
}
