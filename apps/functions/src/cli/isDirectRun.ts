import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Verdadeiro só quando o arquivo executado é este módulo (ex.: `node lib/appAdminGrantCli.mjs`).
// Importar o módulo (testes, outros scripts) não roda a migração.
export function isDirectRun(entry: string | undefined, moduleUrl: string): boolean {
  if (!entry) return false;
  try {
    return realpathSync.native(entry) === realpathSync.native(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
