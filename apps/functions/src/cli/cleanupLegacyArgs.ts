export function parseCleanupLegacyArgs(argv: string[]): { dryRun: boolean } {
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else throw new Error(`argumento desconhecido: ${arg} (use [--dry-run])`);
  }
  return { dryRun };
}

// Firestore e Auth precisam estar ambos no emulador ou ambos fora dele. Metade no emulador
// e metade em produção nunca roda, nem em dry-run (leria o Auth de produção).
export function checkAuthTarget(env: Record<string, string | undefined>): {
  lines: string[];
  canProceed: boolean;
} {
  const firestore = env.FIRESTORE_EMULATOR_HOST;
  const auth = env.FIREBASE_AUTH_EMULATOR_HOST;
  if (auth && !firestore) {
    return {
      lines: [
        `Auth: emulador (${auth})`,
        'AVISO: Auth no emulador com Firestore de produção. Recusando.',
      ],
      canProceed: false,
    };
  }
  if (!auth && firestore) {
    return {
      lines: [
        'Auth: produção (FIREBASE_AUTH_EMULATOR_HOST não definido)',
        'AVISO: Firestore no emulador com Auth de produção. Recusando.',
      ],
      canProceed: false,
    };
  }
  if (auth) return { lines: [`Auth: emulador (${auth})`], canProceed: true };
  return {
    lines: ['Auth: produção (FIREBASE_AUTH_EMULATOR_HOST não definido)'],
    canProceed: true,
  };
}
