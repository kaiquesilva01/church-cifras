// Testes de integração dos adapters do firebase-admin (ministérios) contra o emulador do Firestore.
// Usa só dados sintéticos e não usa o Auth.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { createMinistryDeps } from '../../apps/functions/src/ministries/adminDeps';
import { realAppAdminGrantDeps } from '../../apps/functions/src/cli/appAdminGrantDeps';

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

async function seed(entries: Record<string, Record<string, unknown>>): Promise<void> {
  for (const [path, data] of Object.entries(entries)) {
    await db.doc(path).set(data);
  }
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

describe('createMinistryDeps.runTransaction', () => {
  it('rejeita create em documento existente com ALREADY_EXISTS e não grava o resto da transação', async () => {
    await seed({
      'ministries/hajaluz/members/u1': { uid: 'u1', role: 'admin' },
    });
    const deps = createMinistryDeps();

    const attempt = deps.runTransaction(async (tx) => {
      tx.write({
        op: 'set',
        path: 'ministries/hajaluz/members/u2',
        data: { uid: 'u2', role: 'member' },
      });
      tx.write({
        op: 'create',
        path: 'ministries/hajaluz/members/u1',
        data: { uid: 'u1', role: 'member' },
      });
    });

    await expect(attempt).rejects.toMatchObject({ code: 6 });
    expect(
      (await db.doc('ministries/hajaluz/members/u2').get()).exists,
      'o set da mesma transação não pode ter sido gravado',
    ).toBe(false);
    expect((await db.doc('ministries/hajaluz/members/u1').get()).get('role')).toBe('admin');
  });
});

describe('createMinistryDeps: consultas por usuário', () => {
  beforeEach(async () => {
    await seed({
      'ministries/hajaluz/members/u1': { uid: 'u1', role: 'admin' },
      'ministries/outra/members/u1': { uid: 'u1', role: 'member' },
      'ministries/hajaluz/members/u2': { uid: 'u2', role: 'member' },
      'ministries/hajaluz/requests/u1': { uid: 'u1', status: 'pending' },
      'ministries/outra/requests/u1': { uid: 'u1', status: 'pending' },
      'ministries/terceira/requests/u1': { uid: 'u1', status: 'rejected' },
      'ministries/hajaluz/requests/u2': { uid: 'u2', status: 'pending' },
    });
  });

  it('listMembershipsOfUser devolve os vínculos de duas comunidades só do uid pedido', async () => {
    const memberships = await createMinistryDeps().listMembershipsOfUser('u1');
    const sorted = [...memberships].sort((a, b) => a.ministryId.localeCompare(b.ministryId));
    expect(sorted).toEqual([
      { ministryId: 'hajaluz', role: 'admin' },
      { ministryId: 'outra', role: 'member' },
    ]);
  });

  it('listPendingRequestsOfUser devolve só os pedidos com status pending do uid', async () => {
    const pending = await createMinistryDeps().listPendingRequestsOfUser('u1');
    const ids = pending.map((p) => p.ministryId).sort();
    expect(ids).toEqual(['hajaluz', 'outra']);
  });
});

describe('createMinistryDeps.runTransaction: listAdminUids transacional', () => {
  it('listAdminUids dentro da transação devolve só os admins do ministério', async () => {
    await seed({
      'ministries/hajaluz/members/a1': { uid: 'a1', role: 'admin' },
      'ministries/hajaluz/members/a2': { uid: 'a2', role: 'admin' },
      'ministries/hajaluz/members/m1': { uid: 'm1', role: 'member' },
      'ministries/outra/members/a3': { uid: 'a3', role: 'admin' },
    });

    const admins = await createMinistryDeps().runTransaction(async (tx) =>
      tx.listAdminUids('hajaluz'),
    );

    expect([...admins].sort()).toEqual(['a1', 'a2']);
  });
});

describe('realAppAdminGrantDeps (emulador)', () => {
  // O Auth e o recálculo de claims ficam fora: só as leituras e escritas do Firestore.
  const auth = {
    resolveUidByEmail: async () => 'uid-nao-usado',
    recalcClaims: async () => {},
  };

  it('setAppAdmin falha e não cria users/{uid} quando o perfil não existe', async () => {
    const deps = realAppAdminGrantDeps(db, auth);
    await expect(deps.setAppAdmin('u-sem-perfil')).rejects.toThrow();
    expect((await db.doc('users/u-sem-perfil').get()).exists).toBe(false);
  });

  it('com perfil existente grava appAdmin true e preserva os outros campos', async () => {
    await seed({
      'users/u-perfil': { displayName: 'Dona Sintética', email: 'dona@example.test' },
    });
    await realAppAdminGrantDeps(db, auth).setAppAdmin('u-perfil');
    expect((await db.doc('users/u-perfil').get()).data()).toEqual({
      displayName: 'Dona Sintética',
      email: 'dona@example.test',
      appAdmin: true,
    });
  });

  it('profileExists e readAppAdmin devolvem false quando o documento está ausente', async () => {
    const deps = realAppAdminGrantDeps(db, auth);
    expect(await deps.profileExists('u-ausente')).toBe(false);
    expect(await deps.readAppAdmin('u-ausente')).toBe(false);
  });

  it('readAppAdmin devolve true só quando appAdmin é true', async () => {
    await seed({ 'users/u-admin': { appAdmin: true }, 'users/u-comum': { appAdmin: false } });
    const deps = realAppAdminGrantDeps(db, auth);
    expect(await deps.readAppAdmin('u-admin')).toBe(true);
    expect(await deps.readAppAdmin('u-comum')).toBe(false);
  });
});
