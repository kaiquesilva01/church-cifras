import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { CleanupDeps } from '../ministries/cleanupLegacy';
import { paths } from '../ministries/model';

// Adaptadores do Firestore do cleanup:legacy. O recálculo de claims (Auth) entra de fora,
// para que o CLI ligue o Admin SDK e os testes usem o emulador sem Auth.
export function realCleanupDeps(
  db: Firestore,
  external: { recalcClaims(uid: string): Promise<void> },
): CleanupDeps {
  return {
    recalcClaims: external.recalcClaims,
    listUsers: async () =>
      (await db.collection('users').get()).docs.map((d) => ({
        uid: d.id,
        hasRole: d.get('role') !== undefined,
      })),
    // Só o campo role: update, não set, e nunca o documento inteiro.
    removeRoleField: async (uid) => {
      await db.doc(paths.user(uid)).update({ role: FieldValue.delete() });
    },
    // Coleção raiz `setlists` apenas: ministries/*/setlists não entra aqui.
    listRootSetlistIds: async () => (await db.collection('setlists').get()).docs.map((d) => d.id),
    deleteRootSetlists: async (ids) => {
      const batch = db.batch();
      for (const id of ids) batch.delete(db.doc(`setlists/${id}`));
      await batch.commit();
    },
  };
}
