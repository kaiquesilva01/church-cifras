import { describe, expect, it } from 'vitest';
import { ASSIGNMENT_LOOKUPS_MAX, assignmentId, splitAssignments } from './assignments';

const pairs = (people: number, roles: number) =>
  Array.from({ length: people }, (_, i) => ({ memberId: `p${i}`, roleId: `f${i % roles}` }));

const lookups = (chunk: ReadonlyArray<{ memberId: string; roleId: string }>) =>
  new Set(chunk.flatMap((p) => [`m/${p.memberId}`, `r/${p.roleId}`])).size;

describe('assignmentId', () => {
  it('é memberId_roleId, como a Rule confere', () => {
    expect(assignmentId({ memberId: 'ana', roleId: 'vocal' })).toBe('ana_vocal');
  });
});

describe('splitAssignments', () => {
  it('sem ninguém escalado, não há lote', () => {
    expect(splitAssignments([])).toEqual([]);
  });

  it('equipe pequena cabe num lote só', () => {
    expect(splitAssignments(pairs(8, 7))).toHaveLength(1);
  });

  it('equipe grande vira vários lotes no limite, sem perder ninguém', () => {
    const all = pairs(30, 8);
    const chunks = splitAssignments(all);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(lookups(chunk)).toBeLessThanOrEqual(ASSIGNMENT_LOOKUPS_MAX);
    expect(chunks.flat()).toEqual(all);
  });

  it('descarta a mesma pessoa repetida na mesma função', () => {
    const ana = { memberId: 'ana', roleId: 'vocal' };
    expect(splitAssignments([ana, { ...ana }])).toEqual([[ana]]);
  });
});
