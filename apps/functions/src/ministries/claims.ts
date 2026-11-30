import type { MembershipRole, MinistryDeps } from './deps';

export type Claims = { appAdmin: boolean; hasMinistry: boolean; canUploadSong: boolean };

export function buildClaims(input: { appAdmin: boolean; memberRoles: MembershipRole[] }): Claims {
  return {
    appAdmin: input.appAdmin,
    hasMinistry: input.memberRoles.length > 0,
    canUploadSong: input.appAdmin || input.memberRoles.includes('admin'),
  };
}

// Recalcula os três campos a partir do documento. Devolve true se gravou; false quando não há
// users/{uid} (nada é gravado). Quem conta as claims precisa saber a diferença.
export async function recalcClaims(
  deps: Pick<MinistryDeps, 'readUser' | 'listMembershipsOfUser' | 'setClaims'>,
  uid: string,
): Promise<boolean> {
  const user = await deps.readUser(uid);
  if (!user) return false;
  const memberships = await deps.listMembershipsOfUser(uid);
  await deps.setClaims(
    uid,
    buildClaims({ appAdmin: user.appAdmin, memberRoles: memberships.map((m) => m.role) }),
  );
  return true;
}
