// Uso (em apps/functions, ver docs/deploy.md §20):
//   npm run cleanup:legacy -- [--dry-run]
// Limpeza do legado (#137): recalcula as claims, tira users/{uid}.role e apaga a raiz `setlists`.
// Com --dry-run só conta. Credenciais: Application Default Credentials.
// Com FIRESTORE_EMULATOR_HOST definido, fala com o emulador do Firestore.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { resolveProjectId } from './projectId';
import { realCleanupDeps } from './cleanupLegacyDeps';
import { parseCleanupLegacyArgs } from './cleanupLegacyArgs';
import { isDirectRun } from './isDirectRun';
import { describeTarget } from '../lyrics/backfillTarget';
import { createMinistryDeps } from '../ministries/adminDeps';
import { recalcClaims } from '../ministries/claims';
import { cleanupLegacy } from '../ministries/cleanupLegacy';

async function main(): Promise<void> {
  const { dryRun } = parseCleanupLegacyArgs(process.argv.slice(2));
  // O projeto vem do ADC; sem gcloud configurado (ex.: emulador) use GOOGLE_CLOUD_PROJECT.
  const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;
  initializeApp({ projectId });
  const db = getFirestore();
  const target = describeTarget({
    projectId: await resolveProjectId(db),
    dryRun,
    env: process.env,
  });
  for (const line of target.lines) console.log(line);
  console.log('');
  if (!target.canProceed) {
    process.exitCode = 1;
    return;
  }
  const deps = realCleanupDeps(db, {
    recalcClaims: (uid) => recalcClaims(createMinistryDeps(), uid),
  });
  const report = await cleanupLegacy(deps, { dryRun });
  console.log(report.dryRun ? '[dry-run] nada foi gravado.' : 'Concluído.');
  console.log(`usuários: ${report.users}`);
  console.log(
    `claims${report.dryRun ? ' (a recalcular)' : ' recalculadas'}: ${report.claimsRecomputed}`,
  );
  console.log(
    `campos role ${report.dryRun ? 'a remover' : 'removidos'}: ${report.roleFieldsRemoved}`,
  );
  console.log(
    `setlists da raiz ${report.dryRun ? 'a apagar' : 'apagados'}: ${report.rootSetlistsDeleted}`,
  );
  if (report.failed.length > 0) {
    console.log(`falhas (${report.failed.length}), rode de novo depois de conferir:`);
    for (const uid of report.failed) console.log(`  uid: ${uid}`);
    process.exitCode = 1;
  }
}

if (isDirectRun(process.argv[1], import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
