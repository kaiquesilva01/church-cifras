// Uso (na raiz do repo, ver docs/deploy.md §7):
//   npm run app-admin:grant -w @cifras/functions -- [--dry-run] --email <e-mail>
// Recuperação: marca users/{uid}.appAdmin = true e recalcula as claims. Não cria o perfil.
// Credenciais: Application Default Credentials (no Cloud Shell, a conta da pessoa).
// Com FIRESTORE_EMULATOR_HOST definido, fala com o emulador do Firestore.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { resolveProjectId } from './projectId';
import { realAppAdminGrantDeps } from './appAdminGrantDeps';
import { parseAppAdminGrantArgs } from './appAdminGrantArgs';
import { checkAuthTarget } from './cleanupLegacyArgs';
import { isDirectRun } from './isDirectRun';
import { describeTarget } from '../lyrics/backfillTarget';
import { createMinistryDeps } from '../ministries/adminDeps';
import { recalcClaims } from '../ministries/claims';
import { grantAppAdmin } from '../ministries/appAdminGrant';

async function main(): Promise<void> {
  const { dryRun, email } = parseAppAdminGrantArgs(process.argv.slice(2));
  // Antes de qualquer leitura: Firestore e Auth precisam estar no mesmo alvo (ver checkAuthTarget).
  const auth = checkAuthTarget(process.env);
  if (!auth.canProceed) {
    for (const line of auth.lines) console.log(line);
    console.log('');
    process.exitCode = 1;
    return;
  }
  // O projeto vem do ADC; sem gcloud configurado (ex.: emulador) use GOOGLE_CLOUD_PROJECT.
  const projectId = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;
  initializeApp({ projectId });
  const db = getFirestore();
  const target = describeTarget({
    projectId: await resolveProjectId(db),
    dryRun,
    env: process.env,
  });
  for (const line of [...target.lines, ...auth.lines]) console.log(line);
  console.log('');
  if (!target.canProceed) {
    process.exitCode = 1;
    return;
  }
  const deps = realAppAdminGrantDeps(db, {
    resolveUidByEmail: async (address) => {
      try {
        return (await getAuth().getUserByEmail(address)).uid;
      } catch (error) {
        if ((error as { code?: unknown }).code === 'auth/user-not-found') {
          throw new Error('Nenhum usuário do Auth tem esse e-mail. Nada foi gravado.', {
            cause: error,
          });
        }
        throw error;
      }
    },
    recalcClaims: async (uid) => {
      await recalcClaims(createMinistryDeps(), uid);
    },
  });
  const report = await grantAppAdmin(deps, { email, dryRun });
  console.log(report.dryRun ? '[dry-run] nada foi gravado.' : 'Concluído.');
  console.log(`uid: ${report.uid}`);
  const state = report.alreadyAppAdmin ? 'já era' : dryRun ? 'a gravar' : 'gravado';
  console.log(`admin da app: ${state}`);
  console.log(`claims${report.dryRun ? ' (a recalcular)' : ' recalculadas'}`);
}

if (isDirectRun(process.argv[1], import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
