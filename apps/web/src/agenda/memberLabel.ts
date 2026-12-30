import type { MemberEntry } from './agendaApi';

/** Nome de exibição da pessoa; sem nome no perfil, o e-mail. */
export function memberLabel(member: Pick<MemberEntry, 'displayName' | 'email'>): string {
  return member.displayName ?? member.email ?? 'Pessoa';
}
