import type { MemberEntry } from './agendaApi';
import type { AssignmentPair } from './assignments';
import { memberLabel } from './memberLabel';
import type { Role } from './types';

export interface TeamRow {
  pair: AssignmentPair;
  /** `null` quando a pessoa saiu do ministério. */
  member: MemberEntry | null;
}

export interface TeamGroup {
  /** `null` no grupo das atribuições cuja função foi excluída. */
  role: Role | null;
  rows: TeamRow[];
}

/** Equipe por função, na ordem de `roles` (com as vazias), e por nome dentro de cada uma. */
export function teamGroups(
  pairs: readonly AssignmentPair[],
  roles: readonly Role[],
  members: readonly MemberEntry[],
): TeamGroup[] {
  const people = new Map(members.map((m) => [m.uid, m]));
  const rows = pairs
    .map((pair): TeamRow => ({ pair, member: people.get(pair.memberId) ?? null }))
    .sort((a, b) => {
      if (!a.member || !b.member) return Number(!a.member) - Number(!b.member);
      return memberLabel(a.member).localeCompare(memberLabel(b.member), 'pt-BR');
    });
  const groups: TeamGroup[] = roles.map((role) => ({
    role,
    rows: rows.filter((row) => row.pair.roleId === role.id),
  }));
  const orphans = rows.filter((row) => !roles.some((role) => role.id === row.pair.roleId));
  return orphans.length > 0 ? [...groups, { role: null, rows: orphans }] : groups;
}

/** `Baixo, Violão e Vocal`. */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}
