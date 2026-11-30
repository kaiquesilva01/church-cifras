export function parseCleanupLegacyArgs(argv: string[]): { dryRun: boolean } {
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else throw new Error(`argumento desconhecido: ${arg} (use [--dry-run])`);
  }
  return { dryRun };
}
