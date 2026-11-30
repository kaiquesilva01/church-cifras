import { describe, expect, it, vi } from 'vitest';
import { cleanupLegacy, type CleanupDeps, type CleanupUser } from './cleanupLegacy';

// Usuário padrão: tem conta no Auth e perfil em users/{uid}.
function user(uid: string, extra: Partial<CleanupUser> = {}): CleanupUser {
  return { uid, hasAuth: true, hasProfile: true, hasRole: false, ...extra };
}

function fakeDeps(users: CleanupUser[], rootIds: string[]) {
  const log: string[] = [];
  const deps: CleanupDeps = {
    listUsers: vi.fn(async () => users),
    recalcClaims: vi.fn(async (uid: string) => {
      log.push(`claims:${uid}`);
      return 'written' as const;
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
    const { deps, log } = fakeDeps([user('a', { hasRole: true })], []);
    await cleanupLegacy(deps, { dryRun: false });
    expect(log).toEqual(['claims:a', 'role:a']);
  });

  it('apaga a raiz só depois de tratar os usuários', async () => {
    const { deps, log } = fakeDeps([user('a', { hasRole: true })], ['s1']);
    await cleanupLegacy(deps, { dryRun: false });
    expect(log).toEqual(['claims:a', 'role:a', 'setlists:1']);
  });

  it('dry-run conta sem gravar', async () => {
    const { deps, log } = fakeDeps([user('a', { hasRole: true }), user('b')], ['s1', 's2']);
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

  it('dry-run separa contas sem perfil e perfis sem conta no Auth', async () => {
    const { deps } = fakeDeps(
      [
        user('semPerfil', { hasProfile: false }),
        user('semConta', { hasAuth: false, hasRole: true }),
      ],
      [],
    );
    const report = await cleanupLegacy(deps, { dryRun: true });
    expect(report).toMatchObject({
      claimsRecomputed: 0,
      withoutProfile: ['semPerfil'],
      withoutAuth: ['semConta'],
    });
  });

  it('segunda rodada não remove role nem apaga a raiz; só regrava as claims', async () => {
    const { deps } = fakeDeps([user('a')], []);
    await cleanupLegacy(deps, { dryRun: false });
    const second = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.recalcClaims).toHaveBeenCalledTimes(2);
    expect(deps.removeRoleField).not.toHaveBeenCalled();
    expect(deps.deleteRootSetlists).not.toHaveBeenCalled();
    expect(second.roleFieldsRemoved).toBe(0);
    expect(second.rootSetlistsDeleted).toBe(0);
  });

  it('uma falha de usuário não para o resto; entra em failed e o script sai com erro', async () => {
    const { deps } = fakeDeps([user('a', { hasRole: true }), user('b', { hasRole: true })], []);
    deps.recalcClaims = vi.fn(async (uid: string) => {
      if (uid === 'a') throw new Error('x');
      return 'written' as const;
    });
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.failed).toEqual([{ uid: 'a', message: 'x' }]);
    expect(report.claimsRecomputed).toBe(1);
    // Sem claims recalculadas, o role de 'a' fica: a próxima rodada tenta de novo.
    expect(deps.removeRoleField).toHaveBeenCalledTimes(1);
    expect(deps.removeRoleField).toHaveBeenCalledWith('b');
    expect(report.roleFieldsRemoved).toBe(1);
  });

  it('falha de usuário bloqueia a raiz: nada é apagado e o relatório mantém as falhas', async () => {
    const { deps } = fakeDeps([user('a', { hasRole: true })], ['s1']);
    deps.recalcClaims = vi.fn(async () => {
      throw new Error('x');
    });
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.deleteRootSetlists).not.toHaveBeenCalled();
    expect(report).toMatchObject({
      failed: [{ uid: 'a', message: 'x' }],
      rootSkipped: true,
      rootSetlistsDeleted: 0,
    });
  });

  it('falha no lote da raiz não perde o relatório: para, registra e não lança', async () => {
    const ids = Array.from({ length: 1201 }, (_, i) => `s${i}`);
    const { deps } = fakeDeps([], ids);
    deps.deleteRootSetlists = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('commit falhou'));
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.deleteRootSetlists).toHaveBeenCalledTimes(2);
    expect(report.rootSetlistsDeleted).toBe(500);
    expect(report.rootFailure).toMatch(/commit falhou/);
  });

  it('conta sem perfil: não recalcula claims, não conta e reporta', async () => {
    const { deps } = fakeDeps([user('p', { hasProfile: false })], []);
    deps.recalcClaims = vi.fn(async () => 'noProfile' as const);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.claimsRecomputed).toBe(0);
    expect(report.withoutProfile).toEqual(['p']);
    expect(report.failed).toEqual([]);
  });

  it('perfil sem conta no Auth: não tenta claims, tira o role e reporta', async () => {
    const { deps, log } = fakeDeps([user('o', { hasAuth: false, hasRole: true })], []);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.recalcClaims).not.toHaveBeenCalled();
    expect(log).toEqual(['role:o']);
    expect(report).toMatchObject({ withoutAuth: ['o'], roleFieldsRemoved: 1, failed: [] });
  });

  it('conta apagada entre a listagem e o recálculo vai para withoutAuth, não withoutProfile', async () => {
    const { deps } = fakeDeps([user('r', { hasRole: true })], []);
    deps.recalcClaims = vi.fn(async () => 'noAuth' as const);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.withoutAuth).toEqual(['r']);
    expect(report.withoutProfile).toEqual([]);
    expect(report.roleFieldsRemoved).toBe(1);
    expect(report.failed).toEqual([]);
  });

  it('guarda a mensagem do erro no relatório da falha', async () => {
    const { deps } = fakeDeps([user('a')], []);
    deps.recalcClaims = vi.fn(async () => {
      throw new Error('auth/internal-error: timeout');
    });
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.failed).toEqual([{ uid: 'a', message: 'auth/internal-error: timeout' }]);
  });

  it('só conta a claim depois que o role também foi tirado', async () => {
    const { deps } = fakeDeps([user('a', { hasRole: true })], []);
    deps.removeRoleField = vi.fn(async () => {
      throw new Error('x');
    });
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(report.failed.map((f) => f.uid)).toEqual(['a']);
    expect(report.claimsRecomputed).toBe(0);
  });

  it('apaga a raiz em lotes de 500', async () => {
    const ids = Array.from({ length: 1201 }, (_, i) => `s${i}`);
    const { deps } = fakeDeps([], ids);
    const report = await cleanupLegacy(deps, { dryRun: false });
    expect(deps.deleteRootSetlists).toHaveBeenCalledTimes(3);
    expect(report.rootSetlistsDeleted).toBe(1201);
  });
});
