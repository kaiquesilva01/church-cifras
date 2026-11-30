export type AppAdminGrantDeps = {
  resolveUidByEmail(email: string): Promise<string>; // Auth; lança se o e-mail não existe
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
  const alreadyAppAdmin = await deps.readAppAdmin(uid);
  if (!input.dryRun) {
    if (!alreadyAppAdmin) await deps.setAppAdmin(uid);
    await deps.recalcClaims(uid);
  }
  return { uid, dryRun: input.dryRun, alreadyAppAdmin };
}
