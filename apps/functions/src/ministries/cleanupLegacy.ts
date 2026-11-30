// Limpeza do legado (#137): recalcula as claims (sem role), tira users/{uid}.role e apaga a raiz `setlists`.
// Ordem: usuários antes da raiz. Sem gravar com dryRun; idempotente (rodar de novo não muda nada).
// Os adaptadores reais ficam em cli/cleanupLegacyDeps.ts.

export type CleanupDeps = {
  listUsers(): Promise<Array<{ uid: string; hasRole: boolean }>>;
  recalcClaims(uid: string): Promise<void>;
  removeRoleField(uid: string): Promise<void>; // update({ role: FieldValue.delete() })
  listRootSetlistIds(): Promise<string[]>;
  deleteRootSetlists(ids: string[]): Promise<void>; // lotes de até 500 (o limite do batch)
};

export type CleanupReport = {
  dryRun: boolean;
  users: number;
  claimsRecomputed: number;
  roleFieldsRemoved: number;
  rootSetlistsDeleted: number;
  failed: string[];
};

const BATCH = 500;

export async function cleanupLegacy(
  deps: CleanupDeps,
  input: { dryRun: boolean },
): Promise<CleanupReport> {
  const users = await deps.listUsers();
  const rootIds = await deps.listRootSetlistIds();

  if (input.dryRun) {
    return {
      dryRun: true,
      users: users.length,
      claimsRecomputed: users.length,
      roleFieldsRemoved: users.filter((u) => u.hasRole).length,
      rootSetlistsDeleted: rootIds.length,
      failed: [],
    };
  }

  const report: CleanupReport = {
    dryRun: false,
    users: users.length,
    claimsRecomputed: 0,
    roleFieldsRemoved: 0,
    rootSetlistsDeleted: 0,
    failed: [],
  };

  for (const user of users) {
    try {
      await deps.recalcClaims(user.uid);
      report.claimsRecomputed += 1;
      if (user.hasRole) {
        await deps.removeRoleField(user.uid);
        report.roleFieldsRemoved += 1;
      }
    } catch {
      // Sem claims recalculadas, o role fica: a próxima rodada tenta de novo.
      report.failed.push(user.uid);
    }
  }

  for (let i = 0; i < rootIds.length; i += BATCH) {
    const slice = rootIds.slice(i, i + BATCH);
    await deps.deleteRootSetlists(slice);
    report.rootSetlistsDeleted += slice.length;
  }
  return report;
}
