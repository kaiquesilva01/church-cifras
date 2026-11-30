export type AppAdminGrantDeps = {
  resolveUidByEmail(email: string): Promise<string>; // Auth; lança se o e-mail não existe
  profileExists(uid: string): Promise<boolean>; // users/{uid} existe (o usuário já entrou no app)
  readAppAdmin(uid: string): Promise<boolean>; // users/{uid}.appAdmin, false se ausente
  setAppAdmin(uid: string): Promise<void>; // update({ appAdmin: true }): falha se users/{uid} não existe
  recalcClaims(uid: string): Promise<void>;
};

export type AppAdminGrantReport = { uid: string; dryRun: boolean; alreadyAppAdmin: boolean };

export async function grantAppAdmin(
  deps: AppAdminGrantDeps,
  input: { email: string; dryRun: boolean },
): Promise<AppAdminGrantReport> {
  const uid = await deps.resolveUidByEmail(input.email.trim().toLowerCase());
  // Checado também no dry-run: sem perfil, a gravação real falharia depois.
  if (!(await deps.profileExists(uid))) {
    throw new Error('O admin da app precisa ter entrado no app ao menos uma vez.');
  }
  const alreadyAppAdmin = await deps.readAppAdmin(uid);
  if (!input.dryRun) {
    if (!alreadyAppAdmin) await deps.setAppAdmin(uid);
    try {
      await deps.recalcClaims(uid);
    } catch (error) {
      const cause = error instanceof Error ? error.message : String(error);
      throw new Error(
        `appAdmin gravado para ${uid}, mas as claims falharam: ${cause}. Rode o mesmo comando de novo.`,
        { cause: error },
      );
    }
  }
  return { uid, dryRun: input.dryRun, alreadyAppAdmin };
}
