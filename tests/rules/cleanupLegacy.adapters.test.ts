// Testes de integração do cleanup:legacy (adaptadores reais) contra o emulador do Firestore.
// Usa só dados sintéticos e não usa o Auth: o test:rules sobe só Firestore e Storage, então a lista
// de contas do Auth e o recálculo de claims entram como stub (como em ministerios.adapters.test.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type CollectionReference, type Firestore } from 'firebase-admin/firestore';
import { cleanupLegacy } from '../../apps/functions/src/ministries/cleanupLegacy';
import { realCleanupDeps } from '../../apps/functions/src/cli/cleanupLegacyDeps';

const PROJECT_ID = 'demo-church-cifras';

let db: Firestore;

// Só o emulador: sem FIRESTORE_EMULATOR_HOST o Admin SDK usaria o projeto real via ADC.
function emulatorHost(): string {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) {
    throw new Error('FIRESTORE_EMULATOR_HOST não definido: rode com npm run test:rules.');
  }
  return host;
}

// Mesmo endpoint que env.clearFirestore() usa nos outros testes de rules.
async function clearEmulator(): Promise<void> {
  const url = `http://${emulatorHost()}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) throw new Error(`falha ao limpar o emulador: HTTP ${res.status}`);
}

// Todos os documentos existentes, em qualquer profundidade. listDocuments() também devolve
// os caminhos sem documento próprio (ex.: ministries/hajaluz, que só tem subcoleções).
async function snapshotAll(): Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  async function walk(collection: CollectionReference): Promise<void> {
    for (const ref of await collection.listDocuments()) {
      const snap = await ref.get();
      if (snap.exists) out.set(ref.path, snap.data() ?? {});
      for (const sub of await ref.listCollections()) await walk(sub);
    }
  }
  for (const collection of await db.listCollections()) await walk(collection);
  return out;
}

async function seed(entries: Record<string, Record<string, unknown>>): Promise<void> {
  for (const [path, data] of Object.entries(entries)) {
    await db.doc(path).set(data);
  }
}

// Auth indisponível no test:rules: `authUids` faz o papel da lista de contas; o recálculo só registra.
// `errors` faz o recálculo de um uid falhar com o erro dado (ex.: conta apagada no meio da rodada).
function authStub(authUids: string[], errors: Record<string, unknown> = {}) {
  const recalculated: string[] = [];
  return {
    recalculated,
    listAuthUids: async () => [...authUids],
    recalcClaims: async (uid: string) => {
      recalculated.push(uid);
      if (uid in errors) throw errors[uid];
      return authUids.includes(uid);
    },
  };
}

beforeAll(async () => {
  emulatorHost();
  if (getApps().length === 0) initializeApp({ projectId: PROJECT_ID });
  db = getFirestore();
});

beforeEach(async () => {
  await clearEmulator();
});

afterAll(async () => {
  await clearEmulator();
});

describe('cleanupLegacy com adaptadores reais', () => {
  it('dry-run não altera o emulador', async () => {
    await seed({
      'users/a': { role: 'member', appAdmin: false },
      'setlists/s1': { label: 'Antigo' },
      'ministries/hajaluz/setlists/s1': { label: 'Novo' },
    });
    const before = await snapshotAll();
    const stub = authStub(['a']);
    const report = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: true });
    expect(await snapshotAll()).toEqual(before);
    expect(stub.recalculated).toEqual([]);
    expect(report).toMatchObject({ dryRun: true, roleFieldsRemoved: 1, rootSetlistsDeleted: 1 });
  });

  it('remove role, apaga a raiz e mantém ministries/hajaluz/setlists; segunda rodada não muda nada', async () => {
    await seed({
      'users/a': { role: 'member', appAdmin: false },
      'setlists/s1': { label: 'Antigo' },
      'setlists/rascunho': { label: 'Rascunho' },
      'ministries/hajaluz/setlists/s1': { label: 'Novo' },
      'ministries/hajaluz/members/a': { uid: 'a', role: 'member' },
    });
    const stub = authStub(['a']);
    const first = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: false });
    expect(first).toMatchObject({
      failed: [],
      claimsRecomputed: 1,
      roleFieldsRemoved: 1,
      rootSetlistsDeleted: 2,
    });
    expect(stub.recalculated).toEqual(['a']);
    const after = await snapshotAll();
    expect(after.get('users/a')).toEqual({ appAdmin: false });
    expect(after.has('setlists/s1')).toBe(false);
    expect(after.has('setlists/rascunho')).toBe(false);
    expect(after.get('ministries/hajaluz/setlists/s1')).toEqual({ label: 'Novo' });
    expect(after.get('ministries/hajaluz/members/a')).toEqual({ uid: 'a', role: 'member' });

    const second = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: false });
    expect(await snapshotAll()).toEqual(after);
    expect(second).toMatchObject({ roleFieldsRemoved: 0, rootSetlistsDeleted: 0, failed: [] });
  });

  it('conta apagada no meio da rodada (auth/user-not-found): role sai e cai em withoutAuth', async () => {
    await seed({ 'users/x': { role: 'member', appAdmin: false } });
    const stub = authStub(['x'], {
      x: Object.assign(new Error('There is no user record'), { code: 'auth/user-not-found' }),
    });
    const report = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: false });
    expect(report).toMatchObject({ withoutAuth: ['x'], withoutProfile: [], failed: [] });
    expect((await db.doc('users/x').get()).data()).toEqual({ appAdmin: false });
  });

  it('erro de outro código: o uid vai para failed, o role fica e a raiz não é apagada', async () => {
    await seed({
      'users/y': { role: 'member', appAdmin: false },
      'setlists/z': { label: 'Fica' },
    });
    const stub = authStub(['y'], {
      y: Object.assign(new Error('quota excedida'), { code: 'auth/internal-error' }),
    });
    const report = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: false });
    expect(report.failed).toEqual([{ uid: 'y', message: 'quota excedida' }]);
    expect(report.rootSkipped).toBe(true);
    expect((await db.doc('users/y').get()).data()).toEqual({ role: 'member', appAdmin: false });
    expect((await db.doc('setlists/z').get()).exists).toBe(true);
  });

  it('apaga só o campo role: outros campos ficam, e perfil sem conta no Auth também perde o role', async () => {
    await seed({
      'users/b': { role: 'admin', appAdmin: true, displayName: 'Bia' },
      'users/c': { role: 'member', appAdmin: false },
    });
    const stub = authStub(['c']);
    const report = await cleanupLegacy(realCleanupDeps(db, stub), { dryRun: false });
    expect((await db.doc('users/b').get()).data()).toEqual({ appAdmin: true, displayName: 'Bia' });
    expect((await db.doc('users/c').get()).data()).toEqual({ appAdmin: false });
    expect(report).toMatchObject({ withoutAuth: ['b'], roleFieldsRemoved: 2, failed: [] });
  });
});
