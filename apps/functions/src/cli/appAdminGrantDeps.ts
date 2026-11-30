import type { Firestore } from 'firebase-admin/firestore';
import type { AppAdminGrantDeps } from '../ministries/appAdminGrant';
import { paths } from '../ministries/model';

// Adaptadores do Firestore do app-admin:grant. O Auth (resolver o e-mail) e o recálculo de
// claims entram de fora, para que o CLI ligue o Admin SDK e os testes usem o emulador.
export function realAppAdminGrantDeps(
  db: Firestore,
  external: Pick<AppAdminGrantDeps, 'resolveUidByEmail' | 'recalcClaims'>,
): AppAdminGrantDeps {
  return {
    resolveUidByEmail: external.resolveUidByEmail,
    recalcClaims: external.recalcClaims,
    profileExists: async (uid) => (await db.doc(paths.user(uid)).get()).exists,
    readAppAdmin: async (uid) => (await db.doc(paths.user(uid)).get()).get('appAdmin') === true,
    // update (não set merge): não cria users/{uid} que não existe.
    setAppAdmin: async (uid) => {
      await db.doc(paths.user(uid)).update({ appAdmin: true });
    },
  };
}
