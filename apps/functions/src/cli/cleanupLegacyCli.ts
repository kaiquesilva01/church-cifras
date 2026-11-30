// Uso (em apps/functions, ver docs/deploy.md §20):
//   npm run cleanup:legacy -- [--dry-run]
// Limpeza do legado (#137): recalcula as claims, tira users/{uid}.role e apaga a raiz `setlists`.
// Com --dry-run só conta. Credenciais: Application Default Credentials.
// Com FIRESTORE_EMULATOR_HOST e FIREBASE_AUTH_EMULATOR_HOST definidos, fala com os emuladores.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { resolveProjectId } from './projectId';
import { realCleanupDeps } from './cleanupLegacyDeps';
import { checkAuthTarget, parseCleanupLegacyArgs } from './cleanupLegacyArgs';
import { isDirectRun } from './isDirectRun';
import { describeTarget } from '../lyrics/backfillTarget';
import { createMinistryDeps } from '../ministries/adminDeps';
import { recalcClaims } from '../ministries/claims';
import { cleanupLegacy } from '../ministries/cleanupLegacy';

// Todas as contas do Auth, página a página (listUsers devolve até 1000 por vez).
async function listAuthUids(): Promise<string[]> {
  const uids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, pageToken);
    for (const user of page.users) uids.push(user.uid);
    pageToken = page.pageToken;
  } while (pageToken);
  return uids;
}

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
  const auth = checkAuthTarget(process.env);
  for (const line of [...target.lines, ...auth.lines]) console.log(line);
  console.log('');
  if (!target.canProceed || !auth.canProceed) {
    process.exitCode = 1;
    return;
  }
  const deps = realCleanupDeps(db, {
    listAuthUids,
    recalcClaims: (uid) => recalcClaims(createMinistryDeps(), uid),
  });
  const report = await cleanupLegacy(deps, { dryRun });
  console.log(report.dryRun ? '[dry-run] nada foi gravado.' : 'Concluído.');
  console.log(`usuários (contas e perfis): ${report.users}`);
  console.log(
    `claims${report.dryRun ? ' (a recalcular)' : ' recalculadas'}: ${report.claimsRecomputed}`,
  );
  console.log(
    `campos role ${report.dryRun ? 'a remover' : 'removidos'}: ${report.roleFieldsRemoved}`,
  );
  console.log(
    `setlists da raiz ${report.dryRun ? 'a apagar' : 'apagados'}: ${report.rootSetlistsDeleted}`,
  );
  if (report.withoutProfile.length > 0) {
    console.log(`sem perfil em users/ (claims não recalculadas): ${report.withoutProfile.length}`);
    for (const uid of report.withoutProfile) console.log(`  uid: ${uid}`);
  }
  if (report.withoutAuth.length > 0) {
    console.log(`sem conta no Auth (só o role foi tirado): ${report.withoutAuth.length}`);
    for (const uid of report.withoutAuth) console.log(`  uid: ${uid}`);
  }
  if (report.failed.length > 0) {
    console.log(
      `falhas (${report.failed.length}): a raiz setlists NÃO foi tocada. Rode de novo depois de conferir.`,
    );
    for (const uid of report.failed) console.log(`  uid: ${uid}`);
  }
  if (report.rootSkipped) console.log('raiz setlists: pulada por causa das falhas acima.');
  if (report.rootFailure)
    console.log(`raiz setlists: falhou no meio (${report.rootFailure}). Rode de novo.`);
  if (report.failed.length > 0 || report.rootFailure) process.exitCode = 1;
}

if (isDirectRun(process.argv[1], import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
