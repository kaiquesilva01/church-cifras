import { PRESENCE_LABEL } from './presence';
import type { AssignmentStatus } from './types';

export const PRESENCE_PILL: Record<AssignmentStatus, string> = {
  pending: 'pill pill-amber',
  confirmed: 'pill pill-green',
  absent: 'pill pill-red',
};

/** Selo da presença: a cor nunca vem sem o texto. */
export function PresenceBadge({ status }: { status: AssignmentStatus }) {
  return <span className={PRESENCE_PILL[status]}>{PRESENCE_LABEL[status]}</span>;
}
