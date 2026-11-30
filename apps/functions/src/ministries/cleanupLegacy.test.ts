import { describe, expect, it, vi } from 'vitest';
import { cleanupLegacy, type CleanupDeps } from './cleanupLegacy';

function fakeDeps(users: Array<{ uid: string; hasRole: boolean }>, rootIds: string[]) {
  const log: string[] = [];
  const deps: CleanupDeps = {
    listUsers: vi.fn(async () => users),
    recalcClaims: vi.fn(async (uid: string) => {
      log.push(`claims:${uid}`);
    }),
    removeRoleField: vi.fn(async (uid: string) => {
      log.push(`role:${uid}`);
    }),
    listRootSetlistIds: vi.fn(async () => [...rootIds]),
    deleteRootSetlists: vi.fn(async (ids: string[]) => {
      log.push(`setlists:${ids.length}`);
    }),
  };
  return { deps, log };
}

describe('cleanupLegacy', () => {
  it('recalcula claims antes de tirar o role de cada usuário', async () => {
    const { deps, log } = fakeDeps([{ uid: 'a', hasRole: true }], []);
    await cleanupLegacy(deps, { dryRun: false });
    expect(log).toEqual(['claims:a', 'role:a']);
  });

  it('apaga a raiz só depois de tratar os usuários', async () => {
    const { deps, log } = fakeDeps([{ uid: 'a', hasRole: true }], ['s1']);
    await cleanupLegacy(deps, { dryRun: false });
    expect(log).toEqual(['claims:a', 'role:a', 'setlists:1']);
  });

  it('dry-run conta sem gravar', async () => {
    const { deps, log } = fakeDeps(
      [
        { uid: 'a', hasRole: true },
        { uid: 'b', hasRole: false },
      ],
      ['s1', 's2'],
    );
    const report = await cleanupLegacy(deps, { dryRun: true });
    expect(log).toEqual([]);
    expect(deps.recalcClaims).not.toHaveBeenCalled();
    expect(deps.removeRoleField).not.toHaveBeenCalled();
    expect(deps.deleteRootSetlists).not.toHaveBeenCalled();
    expect(report).toMatchObject({
      dryRun: true,
      users: 2,
      claimsRecomputed: 2,
      roleFieldsRemoved: 1,
      rootSetlistsDeleted: 2,
    });
  });

  it('é idempotente: segunda rodada não muda nada', async () => {
    const { deps } = fakeDeps([{ uid: 'a', hasRole: false }], []);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.removeRoleField).not.toHaveBeenCalled();
    expect(deps.deleteRootSetlists).not.toHaveBeenCalled();
    expect(report.roleFieldsRemoved).toBe(0);
    expect(report.rootSetlistsDeleted).toBe(0);
  });

  it('uma falha de usuário não para o resto; entra em failed e o script sai com erro', async () => {
    const { deps } = fakeDeps(
      [
        { uid: 'a', hasRole: true },
        { uid: 'b', hasRole: true },
      ],
      [],
    );
    deps.recalcClaims = vi.fn(async (uid: string) => {
      if (uid === 'a') throw new Error('x');
    });
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.failed).toEqual(['a']);
    expect(report.claimsRecomputed).toBe(1);
    // Sem claims recalculadas, o role de 'a' fica: a próxima rodada tenta de novo.
    expect(deps.removeRoleField).toHaveBeenCalledTimes(1);
    expect(deps.removeRoleField).toHaveBeenCalledWith('b');
    expect(report.roleFieldsRemoved).toBe(1);
  });

  it('apaga a raiz em lotes de 500', async () => {
    const ids = Array.from({ length: 1201 }, (_, i) => `s${i}`);
    const { deps } = fakeDeps([], ids);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.deleteRootSetlists).toHaveBeenCalledTimes(3);
    expect(report.rootSetlistsDeleted).toBe(1201);
  });
});
