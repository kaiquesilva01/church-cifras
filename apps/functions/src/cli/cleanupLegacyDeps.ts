import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { CleanupDeps } from '../ministries/cleanupLegacy';
import { paths } from '../ministries/model';

// Página do listUsers do Admin SDK: só o que a paginação usa.
export type AuthUsersPage = { users: Array<{ uid: string }>; pageToken?: string };

// Todas as contas do Auth, página a página. fetchPage recebe o token da página anterior (undefined na primeira).
export async function listAllAuthUids(
  fetchPage: (pageToken?: string) => Promise<AuthUsersPage>,
): Promise<string[]> {
  const uids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await fetchPage(pageToken);
    for (const user of page.users) uids.push(user.uid);
    pageToken = page.pageToken;
  } while (pageToken);
  return uids;
}

// Adaptadores do Firestore do cleanup:legacy. A lista de contas do Auth e o recálculo de claims
// entram de fora, para que o CLI ligue o Admin SDK e os testes usem o emulador sem Auth.
export function realCleanupDeps(
  db: Firestore,
  external: {
    listAuthUids(): Promise<string[]>;
    recalcClaims(uid: string): Promise<boolean>;
  },
): CleanupDeps {
  return {
    // União das contas do Auth com os documentos de users/: cada uid sai com os dois sinais.
    listUsers: async () => {
      const authUids = new Set(await external.listAuthUids());
      const profiles = new Map(
        (await db.collection('users').select('role').get()).docs.map((d) => [
          d.id,
          d.get('role') !== undefined,
        ]),
      );
      const uids = new Set([...authUids, ...profiles.keys()]);
      return [...uids].map((uid) => ({
        uid,
        hasAuth: authUids.has(uid),
        hasProfile: profiles.has(uid),
        hasRole: profiles.get(uid) === true,
      }));
    },
    // Conta apagada entre a listagem e o recálculo vira noAuth (não falha). Outros erros são relançados.
    recalcClaims: async (uid) => {
      try {
        return (await external.recalcClaims(uid)) ? 'written' : 'noProfile';
      } catch (error) {
        if ((error as { code?: unknown }).code === 'auth/user-not-found') return 'noAuth';
        throw error;
      }
    },
    // Só o campo role: update, não set, e nunca o documento inteiro.
    removeRoleField: async (uid) => {
      await db.doc(paths.user(uid)).update({ role: FieldValue.delete() });
    },
    // Coleção raiz `setlists` apenas: ministries/*/setlists não entra aqui. select() não baixa os campos.
    listRootSetlistIds: async () =>
      (await db.collection('setlists').select().get()).docs.map((d) => d.id),
    deleteRootSetlists: async (ids) => {
      // O batch do Firestore aceita até 500 operações; o corte de 500 é feito pela lógica pura.
      if (ids.length > 500) throw new Error(`lote com ${ids.length} setlists (máximo 500)`);
      const batch = db.batch();
      for (const id of ids) batch.delete(db.doc(`setlists/${id}`));
      await batch.commit();
    },
  };
}
