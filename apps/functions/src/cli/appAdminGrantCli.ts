// Uso (na raiz do repo, ver docs/deploy.md §7):
//   npm run app-admin:grant -w @cifras/functions -- [--dry-run] --email <e-mail>
// Recuperação: marca users/{uid}.appAdmin = true e recalcula as claims. Não cria o perfil.
// Credenciais: Application Default Credentials (no Cloud Shell, a conta da pessoa).
// Com FIRESTORE_EMULATOR_HOST definido, fala com o emulador do Firestore.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { resolveProjectId } from './projectId';
import { describeTarget } from '../lyrics/backfillTarget';
import { createMinistryDeps } from '../ministries/adminDeps';
import { recalcClaims } from '../ministries/claims';
import { grantAppAdmin, type AppAdminGrantDeps } from '../ministries/appAdminGrant';
import { paths } from '../ministries/model';
import { parseAppAdminGrantArgs } from './appAdminGrantArgs';
import { isDirectRun } from './isDirectRun';

async function main(): Promise<void> {
  const { dryRun, email } = parseAppAdminGrantArgs(process.argv.slice(2));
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
  const deps: AppAdminGrantDeps = {
    resolveUidByEmail: async (address) => (await getAuth().getUserByEmail(address)).uid,
    readAppAdmin: async (uid) => (await db.doc(paths.user(uid)).get()).get('appAdmin') === true,
    // update (não set merge): não cria users/{uid} que não existe.
    setAppAdmin: async (uid) => {
      await db.doc(paths.user(uid)).update({ appAdmin: true });
    },
    recalcClaims: (uid) => recalcClaims(createMinistryDeps(), uid),
  };
  const report = await grantAppAdmin(deps, { email, dryRun });
  const pending = report.dryRun ? ' (a gravar)' : '';
  console.log(report.dryRun ? '[dry-run] nada foi gravado.' : 'Concluído.');
  console.log(`uid: ${report.uid}`);
  console.log(`admin da app${pending}: ${report.alreadyAppAdmin ? 'já era' : 'gravado'}`);
  console.log(`claims${report.dryRun ? ' (a recalcular)' : ' recalculadas'}`);
}

if (isDirectRun(process.argv[1], import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
