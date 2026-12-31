import type { AssignmentPair } from './assignments';
import type { AssignmentStatus } from './types';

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
