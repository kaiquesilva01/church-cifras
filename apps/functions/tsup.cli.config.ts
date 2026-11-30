import { defineConfig } from 'tsup';

// CLIs de manutenção (src/cli/*Cli.ts: app-admin:grant e cleanup:legacy). Não entram no bundle das Functions:
// clean: false para nunca apagar lib/index.js (o que está publicado); firebase-admin e
// firebase-functions ficam de fora do bundle.
export default defineConfig({
  entry: ['src/cli/appAdminGrantCli.ts', 'src/cli/cleanupLegacyCli.ts'],
  outDir: 'lib',
  format: ['esm'],
  target: 'node22',
  clean: false,
  noExternal: [/^@cifras\//],
  external: ['firebase-admin', 'firebase-functions'],
});
