import { describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { listAllAuthUids, realCleanupDeps } from './cleanupLegacyDeps';

// Só o recálculo de claims é exercitado aqui: o db não é tocado nesse caminho.
const noDb = {} as Firestore;

describe('realCleanupDeps.recalcClaims', () => {
  it('true vira written e false vira noProfile', async () => {
    const written = realCleanupDeps(noDb, {
      listAuthUids: async () => [],
      recalcClaims: async () => true,
    });
    const noProfile = realCleanupDeps(noDb, {
      listAuthUids: async () => [],
      recalcClaims: async () => false,
    });
    expect(await written.recalcClaims('a')).toBe('written');
    expect(await noProfile.recalcClaims('a')).toBe('noProfile');
  });

  it('auth/user-not-found vira noAuth (conta apagada entre a listagem e o recálculo)', async () => {
    const deps = realCleanupDeps(noDb, {
      listAuthUids: async () => [],
      recalcClaims: vi.fn(async () => {
        throw Object.assign(new Error('There is no user record'), { code: 'auth/user-not-found' });
      }),
    });
    expect(await deps.recalcClaims('gone')).toBe('noAuth');
  });

  it('qualquer outro código de erro é relançado, para cair em failed', async () => {
    const error = Object.assign(new Error('quota'), { code: 'auth/internal-error' });
    const deps = realCleanupDeps(noDb, {
      listAuthUids: async () => [],
      recalcClaims: async () => {
        throw error;
      },
    });
    await expect(deps.recalcClaims('a')).rejects.toBe(error);
  });
});

describe('listAllAuthUids', () => {
  it('percorre as páginas até o pageToken acabar', async () => {
    const calls: Array<string | undefined> = [];
    const fetchPage = vi.fn(async (token?: string) => {
      calls.push(token);
      if (token === undefined) {
        return { users: [{ uid: 'a' }, { uid: 'b' }], pageToken: 'p2' };
      }
      return { users: [{ uid: 'c' }] };
    });
    expect(await listAllAuthUids(fetchPage)).toEqual(['a', 'b', 'c']);
    expect(calls).toEqual([undefined, 'p2']);
  });

  it('uma página sem pageToken encerra logo', async () => {
    const fetchPage = vi.fn(async () => ({ users: [{ uid: 'x' }] }));
    expect(await listAllAuthUids(fetchPage)).toEqual(['x']);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('sem contas: uma chamada e lista vazia', async () => {
    const fetchPage = vi.fn(async () => ({ users: [] }));
    expect(await listAllAuthUids(fetchPage)).toEqual([]);
  });
});
