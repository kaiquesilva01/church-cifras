import { describe, expect, it, vi } from 'vitest';
import { grantAppAdmin, type AppAdminGrantDeps } from './appAdminGrant';

function fakeDeps(overrides: Partial<AppAdminGrantDeps> = {}) {
  const calls = { set: [] as string[], recalc: [] as string[] };
  const deps: AppAdminGrantDeps = {
    resolveUidByEmail: vi.fn(async () => 'uid-dona'),
    profileExists: vi.fn(async () => true),
    readAppAdmin: vi.fn(async () => false),
    setAppAdmin: vi.fn(async (uid: string) => {
      calls.set.push(uid);
    }),
    recalcClaims: vi.fn(async (uid: string) => {
      calls.recalc.push(uid);
    }),
    ...overrides,
  };
  return { deps, calls };
}

describe('grantAppAdmin', () => {
  it('grava appAdmin e recalcula as claims', async () => {
    const { deps, calls } = fakeDeps();
    const report = await grantAppAdmin(deps, { email: 'Dona@Exemplo.test', dryRun: false });
    expect(deps.resolveUidByEmail).toHaveBeenCalledWith('dona@exemplo.test');
    expect(calls.set).toEqual(['uid-dona']);
    expect(calls.recalc).toEqual(['uid-dona']);
    expect(report).toEqual({ uid: 'uid-dona', dryRun: false, alreadyAppAdmin: false });
  });
  it('dry-run não grava nem recalcula', async () => {
    const { deps, calls } = fakeDeps();
    await grantAppAdmin(deps, { email: 'dona@exemplo.test', dryRun: true });
    expect(calls.set).toEqual([]);
    expect(calls.recalc).toEqual([]);
  });
  it('é idempotente: já admin ainda recalcula, sem regravar appAdmin', async () => {
    const { deps, calls } = fakeDeps({ readAppAdmin: vi.fn(async () => true) });
    const report = await grantAppAdmin(deps, { email: 'dona@exemplo.test', dryRun: false });
    expect(calls.set).toEqual([]);
    expect(calls.recalc).toEqual(['uid-dona']);
    expect(report.alreadyAppAdmin).toBe(true);
  });
  it('e-mail sem usuário no Auth: erro, nada gravado', async () => {
    const { deps, calls } = fakeDeps({
      resolveUidByEmail: vi.fn(async () => {
        throw new Error('nenhum usuário');
      }),
    });
    await expect(grantAppAdmin(deps, { email: 'x@exemplo.test', dryRun: false })).rejects.toThrow();
    expect(calls.set).toEqual([]);
  });
  it('sem perfil em users: erro também no dry-run, nada gravado', async () => {
    for (const dryRun of [false, true]) {
      const { deps, calls } = fakeDeps({ profileExists: vi.fn(async () => false) });
      await expect(grantAppAdmin(deps, { email: 'dona@exemplo.test', dryRun })).rejects.toThrow(
        'O admin da app precisa ter entrado no app ao menos uma vez.',
      );
      expect(calls.set).toEqual([]);
      expect(calls.recalc).toEqual([]);
    }
  });
  it('falha no recálculo: diz o que foi gravado e pede para rodar de novo', async () => {
    const { deps, calls } = fakeDeps({
      recalcClaims: vi.fn(async () => {
        throw new Error('permission denied');
      }),
    });
    const attempt = grantAppAdmin(deps, { email: 'dona@exemplo.test', dryRun: false });
    await expect(attempt).rejects.toThrow(
      'appAdmin gravado para uid-dona, mas as claims falharam: permission denied. Rode o mesmo comando de novo.',
    );
    expect(calls.set).toEqual(['uid-dona']);
  });
});
