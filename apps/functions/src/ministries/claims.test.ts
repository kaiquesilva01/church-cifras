import { describe, expect, it } from 'vitest';
import { buildClaims, recalcClaims } from './claims';
import { createFakeMinistryDeps } from './fakeDeps';

describe('buildClaims', () => {
  it.each([
    [
      { appAdmin: false, memberRoles: ['member'] },
      { appAdmin: false, hasMinistry: true, canUploadSong: false },
    ],
    [
      { appAdmin: false, memberRoles: ['admin'] },
      { appAdmin: false, hasMinistry: true, canUploadSong: true },
    ],
    [
      { appAdmin: true, memberRoles: [] },
      { appAdmin: true, hasMinistry: false, canUploadSong: true },
    ],
    [
      { appAdmin: false, memberRoles: [] },
      { appAdmin: false, hasMinistry: false, canUploadSong: false },
    ],
  ])('buildClaims %#', (input, expected) =>
    expect(buildClaims(input as Parameters<typeof buildClaims>[0])).toEqual(expected),
  );
});

describe('recalcClaims', () => {
  it('grava só os três campos, sem role', async () => {
    const { deps, claimCalls } = createFakeMinistryDeps({
      'users/u1': { role: 'member', appAdmin: false },
      'ministries/hajaluz/members/u1': { uid: 'u1', role: 'member' },
    });
    await recalcClaims(deps, 'u1');
    expect(claimCalls).toEqual([
      ['u1', { appAdmin: false, hasMinistry: true, canUploadSong: false }],
    ]);
    expect(Object.keys(claimCalls[0]?.[1] ?? {}).sort()).toEqual([
      'appAdmin',
      'canUploadSong',
      'hasMinistry',
    ]);
  });

  it('admin de ministério ganha canUploadSong, sem role', async () => {
    const { deps, claimCalls } = createFakeMinistryDeps({
      'users/u1': { appAdmin: false },
      'ministries/hajaluz/members/u1': { uid: 'u1', role: 'admin' },
    });
    await recalcClaims(deps, 'u1');
    expect(claimCalls).toEqual([
      ['u1', { appAdmin: false, hasMinistry: true, canUploadSong: true }],
    ]);
  });

  it('usuário inexistente: não grava claims', async () => {
    const { deps, claimCalls } = createFakeMinistryDeps({});
    expect(await recalcClaims(deps, 'ghost')).toBe(false);
    expect(claimCalls).toEqual([]);
  });

  it('devolve true quando grava as claims', async () => {
    const { deps } = createFakeMinistryDeps({ 'users/u1': { appAdmin: false } });
    expect(await recalcClaims(deps, 'u1')).toBe(true);
  });
});
