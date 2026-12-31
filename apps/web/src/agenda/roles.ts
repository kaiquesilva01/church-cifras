import type { Role } from './types';

export const ROLE_NAME_MAX = 40;
/** Mesmo limite da Rule `members.roles` (`size() <= 30`). */
export const ROLES_PER_MEMBER_MAX = 30;

/**
 * Id da função: sem acento, minúsculas, qualquer sequência fora de [a-z0-9] vira "-", sem "-" nas pontas.
 * Null quando não sobra letra ou número. Casa a Rule `[a-z0-9-]{1,60}`.
 */
export function normalizeRoleId(name: string): string | null {
  const id = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id === '' ? null : id;
}

export type RoleNameError = 'empty' | 'too-long' | 'no-letters' | 'duplicate';

/** Valida o nome digitado antes de gravar. `existingIds` são os ids já carregados. */
export function checkRoleName(
  name: string,
  existingIds: ReadonlySet<string>,
): RoleNameError | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (trimmed.length > ROLE_NAME_MAX) return 'too-long';
  const id = normalizeRoleId(trimmed);
  if (id === null) return 'no-letters';
  if (existingIds.has(id)) return 'duplicate';
  return null;
}

/**
 * Resumo da linha do membro. Nomes das funções existentes, na ordem da lista de funções.
 * Só ids órfãs (função excluída) viram "Função excluída"; nenhuma órfã e nenhuma função vira "Sem função".
 */
export function roleSummary(memberRoles: readonly string[], roles: readonly Role[]): string {
  const names = roles.filter((r) => memberRoles.includes(r.id)).map((r) => r.name);
  if (names.length > 0) return names.join(', ');
  const hasOrphan = memberRoles.some((id) => !roles.some((r) => r.id === id));
  return hasOrphan ? 'Função excluída' : 'Sem função';
}

/** Põe a função recém-criada no lugar dela, na ordem de `listRoles`. */
export function insertRole(roles: readonly Role[], role: Role): Role[] {
  return [...roles, role].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
