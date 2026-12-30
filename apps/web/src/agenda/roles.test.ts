import { describe, expect, it } from 'vitest';
import { checkRoleName, normalizeRoleId, roleSummary } from './roles';
import type { Role } from './types';

const role = (id: string, name: string): Role => ({
  id,
  name,
  createdAt: null,
  createdBy: 'uid-admin',
});
const ROLES = [
  role('guitarra', 'Guitarra'),
  role('backing-vocal', 'Backing Vocal'),
  role('sonoplastia', 'Sonoplastia'),
];

describe('normalizeRoleId', () => {
  it.each([
    ['Guitarra', 'guitarra'],
    ['Backing Vocal', 'backing-vocal'],
    ['  Violão/Guitarra  ', 'violao-guitarra'],
    ['Sonoplastia!!', 'sonoplastia'],
    ['Saxofone   Tenor', 'saxofone-tenor'],
    ['--coral--', 'coral'],
  ])('%s vira %s', (name, id) => {
    expect(normalizeRoleId(name)).toBe(id);
  });

  it('devolve null quando não sobra letra ou número', () => {
    expect(normalizeRoleId('!!!')).toBeNull();
    expect(normalizeRoleId('   ')).toBeNull();
  });

  it('nome com ou sem acento e em outra caixa dá o mesmo id', () => {
    expect(normalizeRoleId('Sonoplástia')).toBe(normalizeRoleId('SONOPLASTIA'));
  });
});

describe('checkRoleName', () => {
  const existing = new Set(['guitarra']);

  it('acusa vazio, longo demais, sem letras e duplicado', () => {
    expect(checkRoleName('   ', existing)).toBe('empty');
    expect(checkRoleName('a'.repeat(41), existing)).toBe('too-long');
    expect(checkRoleName('!!!', existing)).toBe('no-letters');
    expect(checkRoleName(' GUITÁRRA ', existing)).toBe('duplicate');
  });

  it('aceita 40 caracteres e nome novo', () => {
    expect(checkRoleName('a'.repeat(40), existing)).toBeNull();
    expect(checkRoleName('Violino', existing)).toBeNull();
  });
});

describe('roleSummary', () => {
  it('lista os nomes na ordem das funções, não na do membro', () => {
    expect(roleSummary(['sonoplastia', 'guitarra'], ROLES)).toBe('Guitarra, Sonoplastia');
  });

  it('sem função vira "Sem função"', () => {
    expect(roleSummary([], ROLES)).toBe('Sem função');
  });

  it('só função excluída vira "Função excluída"; as excluídas não entram nos nomes', () => {
    expect(roleSummary(['apagada'], ROLES)).toBe('Função excluída');
    expect(roleSummary(['guitarra', 'apagada'], ROLES)).toBe('Guitarra');
  });
});
