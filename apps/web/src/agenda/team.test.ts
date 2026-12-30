import { describe, expect, it } from 'vitest';
import type { MemberEntry } from './agendaApi';
import { joinNames, teamGroups } from './team';
import type { Role } from './types';

const role = (id: string, name: string): Role => ({ id, name, createdAt: null, createdBy: 'u' });
const member = (uid: string, displayName: string | null, email: string | null = null) =>
  ({ uid, displayName, email, photoURL: null, roles: [] }) satisfies MemberEntry;

const roles = [role('guitarra', 'Guitarra'), role('vocal', 'Vocal')];
const members = [member('zeca', null, 'amelia@x'), member('bia', 'Bia'), member('ana', 'Ana')];
const pair = (memberId: string, roleId: string) => ({ memberId, roleId });

describe('teamGroups', () => {
  it('segue a ordem das funções, com as vazias, e ordena as pessoas pelo nome exibido', () => {
    const groups = teamGroups(
      [pair('bia', 'vocal'), pair('ana', 'vocal'), pair('zeca', 'vocal')],
      roles,
      members,
    );
    expect(groups.map((g) => [g.role?.name, g.rows.map((r) => r.pair.memberId)])).toEqual([
      ['Guitarra', []],
      ['Vocal', ['zeca', 'ana', 'bia']],
    ]);
  });

  it('quem saiu fica por último, sem membro; função excluída vira um grupo no fim', () => {
    const groups = teamGroups(
      [pair('saiu', 'vocal'), pair('ana', 'vocal'), pair('bia', 'teclado')],
      roles,
      members,
    );
    expect(groups[1]!.rows.map((r) => r.member?.uid ?? null)).toEqual(['ana', null]);
    expect(groups[2]!.role).toBeNull();
    expect(groups[2]!.rows.map((r) => r.pair)).toEqual([pair('bia', 'teclado')]);
  });
});

describe('joinNames', () => {
  it('junta com vírgula e "e"', () => {
    expect(joinNames(['Violão'])).toBe('Violão');
    expect(joinNames(['Violão', 'Vocal'])).toBe('Violão e Vocal');
    expect(joinNames(['Baixo', 'Violão', 'Vocal'])).toBe('Baixo, Violão e Vocal');
  });
});
