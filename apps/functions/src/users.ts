import { isAppAdminEmail } from './adminEmails';
import { buildClaims, type Claims } from './ministries/claims';

export type UserDeps = {
  setClaims(uid: string, claims: Claims): Promise<void>;
  writeUser(uid: string, data: Record<string, unknown>, merge: boolean): Promise<void>;
  userExists(uid: string): Promise<boolean>;
  now(): Date;
};

const CLAIM_ATTEMPTS = 3;

async function setClaimsWithRetry(deps: UserDeps, uid: string, claims: Claims): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < CLAIM_ATTEMPTS; attempt += 1) {
    try {
      await deps.setClaims(uid, claims);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function createUserProfile(
  deps: UserDeps,
  user: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
    displayName?: string;
    photoURL?: string;
  },
  adminEmails: string[],
): Promise<void> {
  // Evento duplicado não pode sobrescrever quem já tem documento.
  if (await deps.userExists(user.uid)) return;
  const appAdmin = isAppAdminEmail(user.email, user.emailVerified === true, adminEmails);
  await setClaimsWithRetry(deps, user.uid, buildClaims({ appAdmin, memberRoles: [] }));
  await deps.writeUser(
    user.uid,
    {
      displayName: user.displayName ?? null,
      email: user.email ?? null,
      photoURL: user.photoURL ?? null,
      appAdmin,
      createdAt: deps.now(),
    },
    false,
  );
}
