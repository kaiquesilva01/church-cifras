// Limpeza do legado (#137): recalcula as claims (sem role), tira users/{uid}.role e apaga a raiz `setlists`.
// Ordem: usuários antes da raiz. A raiz só é tocada se a etapa de usuários não teve falha.
// Com dryRun não grava nada. Rodar de novo regrava as claims e não muda os dados.
// Os adaptadores reais ficam em cli/cleanupLegacyDeps.ts.

// Uma entrada por uid: a conta do Auth e o documento users/{uid} podem existir separadamente.
export type CleanupUser = {
  uid: string;
  hasAuth: boolean;
  hasProfile: boolean;
  hasRole: boolean;
};

// Desfecho do recálculo: 'written' gravou; 'noProfile' não há users/{uid}; 'noAuth' a conta sumiu do Auth.
export type RecalcOutcome = 'written' | 'noProfile' | 'noAuth';

export type CleanupDeps = {
  listUsers(): Promise<CleanupUser[]>;
  recalcClaims(uid: string): Promise<RecalcOutcome>;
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
  failed: Array<{ uid: string; message: string }>; // mensagem do erro, para o operador
  withoutProfile: string[]; // conta no Auth sem users/{uid}: claims não recalculadas
  withoutAuth: string[]; // users/{uid} sem conta no Auth: só o role é tirado
  rootSkipped: boolean; // raiz não tocada porque a etapa de usuários teve falhas
  rootFailure?: string; // erro do lote da raiz: os lotes anteriores já foram apagados
};

const BATCH = 500;

export async function cleanupLegacy(
  deps: CleanupDeps,
  input: { dryRun: boolean },
): Promise<CleanupReport> {
  const users = await deps.listUsers();
  const rootIds = await deps.listRootSetlistIds();
  const report: CleanupReport = {
    dryRun: input.dryRun,
    users: users.length,
    claimsRecomputed: 0,
    roleFieldsRemoved: 0,
    rootSetlistsDeleted: 0,
    failed: [],
    withoutProfile: [],
    withoutAuth: [],
    rootSkipped: false,
  };

  if (input.dryRun) {
    report.claimsRecomputed = users.filter((u) => u.hasAuth && u.hasProfile).length;
    report.roleFieldsRemoved = users.filter((u) => u.hasRole).length;
    report.withoutProfile = users.filter((u) => u.hasAuth && !u.hasProfile).map((u) => u.uid);
    report.withoutAuth = users.filter((u) => !u.hasAuth).map((u) => u.uid);
    report.rootSetlistsDeleted = rootIds.length;
    return report;
  }

  for (const user of users) {
    let outcome: RecalcOutcome | undefined;
    try {
      if (user.hasAuth) outcome = await deps.recalcClaims(user.uid);
      if (user.hasRole) await deps.removeRoleField(user.uid);
    } catch (error) {
      // Sem claims e sem role removido, a próxima rodada tenta de novo.
      report.failed.push({
        uid: user.uid,
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (outcome === 'written') report.claimsRecomputed += 1;
    if (user.hasRole) report.roleFieldsRemoved += 1;
    if (!user.hasAuth || outcome === 'noAuth') report.withoutAuth.push(user.uid);
    else if (outcome === 'noProfile') report.withoutProfile.push(user.uid);
  }

  if (report.failed.length > 0) {
    report.rootSkipped = true;
    return report;
  }

  try {
    for (let i = 0; i < rootIds.length; i += BATCH) {
      const slice = rootIds.slice(i, i + BATCH);
      await deps.deleteRootSetlists(slice);
      report.rootSetlistsDeleted += slice.length;
    }
  } catch (error) {
    report.rootFailure = error instanceof Error ? error.message : String(error);
  }
  return report;
}
