export function parseAppAdminGrantArgs(argv: string[]): { dryRun: boolean; email: string } {
  let dryRun = false;
  let email: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--email') {
      if (email !== undefined) throw new Error('Informe --email uma vez só.');
      email = argv[++i];
    } else throw new Error(`argumento desconhecido: ${arg} (use --email <e-mail> [--dry-run])`);
  }
  if (!email) throw new Error('Informe --email <e-mail>.');
  if (!email.includes('@')) throw new Error('O --email precisa ser um e-mail (com @).');
  return { dryRun, email };
}
