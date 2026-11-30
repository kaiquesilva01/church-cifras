export function parseAdminEmails(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0);
}

// Só e-mail verificado da lista ADMIN_EMAILS vira admin da app (no primeiro login).
export function isAppAdminEmail(
  email: string | undefined,
  emailVerified: boolean,
  adminEmails: string[],
): boolean {
  if (!email || emailVerified !== true) return false;
  return adminEmails.includes(email.trim().toLowerCase());
}
