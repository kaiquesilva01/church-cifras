import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-church-cifras',
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

type Db = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

const setlistData = (over: Record<string, unknown> = {}) => ({
  date: '2026-11-22',
  label: 'Domingo',
  items: [],
  expiresAt: Timestamp.fromDate(new Date('2026-12-23T03:00:00Z')),
  createdBy: 'm1',
  createdAt: serverTimestamp(),
  updatedBy: 'm1',
  updatedAt: serverTimestamp(),
  ...over,
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'ministries/hajaluz'), {
      name: 'Haja Luz',
      nameNormalized: 'haja luz',
      city: 'São Paulo',
    });
    await setDoc(doc(db, 'ministries/outro'), {
      name: 'Outro',
      nameNormalized: 'outro',
      city: 'Sumaré',
    });
    await setDoc(doc(db, 'ministries/hajaluz/members/m1'), { uid: 'm1', role: 'admin' });
    await setDoc(doc(db, 'ministries/hajaluz/members/m2'), { uid: 'm2', role: 'member' });
    await setDoc(doc(db, 'ministries/outro/members/o1'), { uid: 'o1', role: 'member' });
    await setDoc(doc(db, 'ministries/outro/members/o2'), { uid: 'o2', role: 'admin' });
    await setDoc(doc(db, 'ministries/hajaluz/requests/r1'), { uid: 'r1', status: 'pending' });
    await setDoc(doc(db, 'ministries/hajaluz/setlists/s1'), setlistData({ date: '2099-12-31' }));
  });
});

type Ctx =
  | 'deslogado'
  | 'semVinculo'
  | 'removido'
  | 'membroHaja'
  | 'adminHaja'
  | 'membroOutro'
  | 'adminOutro'
  | 'adminApp'
  | 'pedinte';

const CTX: Record<Ctx, () => Db> = {
  deslogado: () => env.unauthenticatedContext().firestore(),
  semVinculo: () => env.authenticatedContext('x1', {}).firestore(),
  removido: () =>
    env
      .authenticatedContext('ex', { role: 'admin', hasMinistry: true, canUploadSong: true })
      .firestore(),
  membroHaja: () => env.authenticatedContext('m2', { hasMinistry: true }).firestore(),
  adminHaja: () =>
    env.authenticatedContext('m1', { hasMinistry: true, canUploadSong: true }).firestore(),
  membroOutro: () => env.authenticatedContext('o1', { hasMinistry: true }).firestore(),
  adminOutro: () =>
    env.authenticatedContext('o2', { hasMinistry: true, canUploadSong: true }).firestore(),
  adminApp: () => env.authenticatedContext('app', { appAdmin: true }).firestore(),
  pedinte: () => env.authenticatedContext('r1', {}).firestore(),
};
const UID: Record<Ctx, string> = {
  deslogado: 'anon',
  semVinculo: 'x1',
  removido: 'ex',
  membroHaja: 'm2',
  adminHaja: 'm1',
  membroOutro: 'o1',
  adminOutro: 'o2',
  adminApp: 'app',
  pedinte: 'r1',
};
const TODOS = Object.keys(CTX) as Ctx[];

// Quem pode ler (S na matriz); os demais contextos são negados.
const LEITURAS: Array<[string, Ctx[]]> = [
  ['ministries/hajaluz', TODOS.filter((c) => c !== 'deslogado')],
  ['ministries/hajaluz/members/m2', ['membroHaja', 'adminHaja', 'adminApp']],
  // Colega de ministério: o membro vê a equipe da escala (#198).
  ['ministries/hajaluz/members/m1', ['membroHaja', 'adminHaja', 'adminApp']],
  ['ministries/outro/members/o1', ['membroOutro', 'adminOutro', 'adminApp']],
  ['ministries/hajaluz/requests/r1', ['adminHaja', 'adminApp', 'pedinte']],
  ['ministries/hajaluz/setlists/s1', ['membroHaja', 'adminHaja']],
];

describe('ministerios: leitura', () => {
  for (const [path, permitidos] of LEITURAS) {
    for (const nome of TODOS) {
      it(`get ${path} (${nome}) ${permitidos.includes(nome) ? 'permite' : 'nega'}`, async () => {
        const op = getDoc(doc(CTX[nome](), path));
        if (permitidos.includes(nome)) await assertSucceeds(op);
        else await assertFails(op);
      });
    }
  }
});

describe('ministerios: consulta de grupo', () => {
  for (const nome of TODOS) {
    it(`members e requests (${nome}): só admin da app`, async () => {
      const db = CTX[nome]();
      const op = Promise.all([
        getDocs(collectionGroup(db, 'members')),
        getDocs(collectionGroup(db, 'requests')),
      ]);
      if (nome === 'adminApp') await assertSucceeds(op);
      else await assertFails(op);
    });
  }
});

describe('ministerios: repertórios fora do ministério', () => {
  // Admin da app vê vínculos e pedidos, nunca repertórios de ministério (sem regra de grupo).
  it('consulta de grupo de setlists (adminApp, sem vínculo): negada', async () => {
    await assertFails(getDocs(collectionGroup(CTX.adminApp(), 'setlists')));
  });
});

describe('ministerios: escrita', () => {
  for (const nome of TODOS) {
    const permite = nome === 'adminHaja' || nome === 'membroHaja';
    it(`cria setlist do ministério (${nome}): ${permite ? 'permite' : 'nega'}`, async () => {
      const op = setDoc(
        doc(CTX[nome](), 'ministries/hajaluz/setlists/n1'),
        setlistData({ createdBy: UID[nome], updatedBy: UID[nome] }),
      );
      if (permite) await assertSucceeds(op);
      else await assertFails(op);
    });

    it(`não atualiza ministries/hajaluz pelo cliente (${nome})`, async () => {
      await assertFails(updateDoc(doc(CTX[nome](), 'ministries/hajaluz'), { name: 'X' }));
    });

    it(`não cria members pelo cliente (${nome})`, async () => {
      await assertFails(
        setDoc(doc(CTX[nome](), 'ministries/hajaluz/members/x'), { uid: 'x', role: 'member' }),
      );
    });
  }

  it('setlist do ministério com rehearsalAt fora da janela de date: negado para admin', async () => {
    await assertFails(
      setDoc(
        doc(CTX.adminHaja(), 'ministries/hajaluz/setlists/n2'),
        setlistData({ rehearsalAt: Timestamp.fromDate(new Date('2027-01-15T19:00:00Z')) }),
      ),
    );
  });

  it('setlist do ministério com createdBy de outro uid: negado para admin', async () => {
    await assertFails(
      setDoc(
        doc(CTX.adminHaja(), 'ministries/hajaluz/setlists/n3'),
        setlistData({ createdBy: 'outro' }),
      ),
    );
  });
});

describe('ministerios: listagem do ministério', () => {
  const POR_COLECAO: Array<[string, Ctx[]]> = [
    ['members', ['membroHaja', 'adminHaja', 'adminApp']],
    ['requests', ['adminHaja', 'adminApp']],
  ];
  for (const [colecao, PERMITIDOS] of POR_COLECAO) {
    for (const nome of TODOS) {
      it(`lista ${colecao} do ministério (${nome}) ${PERMITIDOS.includes(nome) ? 'permite' : 'nega'}`, async () => {
        const op = getDocs(collection(CTX[nome](), `ministries/hajaluz/${colecao}`));
        if (PERMITIDOS.includes(nome)) await assertSucceeds(op);
        else await assertFails(op);
      });
    }
  }
});

describe('ministerios: edição e exclusão do setlist', () => {
  const S1 = 'ministries/hajaluz/setlists/s1';
  const S2 = 'ministries/hajaluz/setlists/s2';
  // withSecurityRulesDisabled não devolve o resultado do callback: guarda numa variável.
  const atual = async (path = S1) => {
    let dados = undefined as { createdBy: string; createdAt: Timestamp } | undefined;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), path));
      dados = snap.data() as { createdBy: string; createdAt: Timestamp };
    });
    if (!dados) throw new Error(`${path} não semeado`);
    return dados;
  };

  it('edita setlist do ministério (adminHaja): permite, reenviando createdBy e createdAt', async () => {
    const a = await atual();
    await assertSucceeds(
      setDoc(
        doc(CTX.adminHaja(), S1),
        setlistData({
          label: 'Noite',
          createdBy: a.createdBy,
          createdAt: a.createdAt,
          updatedBy: 'm1',
        }),
      ),
    );
  });

  it('membro edita setlist agendado do ministério (membroHaja): permite', async () => {
    const a = await atual();
    await assertSucceeds(
      setDoc(
        doc(CTX.membroHaja(), S1),
        setlistData({
          label: 'Noite',
          date: '2099-12-31',
          createdBy: a.createdBy,
          createdAt: a.createdAt,
          updatedBy: 'm2',
        }),
      ),
    );
  });

  it('membro não muda a data de setlist realizado do ministério: negado', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), S2), setlistData({ date: '2000-01-01' }));
    });
    const a = await atual(S2);
    await assertFails(
      setDoc(
        doc(CTX.membroHaja(), S2),
        setlistData({
          date: '2026-11-29',
          createdBy: a.createdBy,
          createdAt: a.createdAt,
          updatedBy: 'm2',
        }),
      ),
    );
  });

  for (const nome of TODOS.filter((c) => c !== 'adminHaja' && c !== 'membroHaja')) {
    it(`não edita setlist do ministério (${nome})`, async () => {
      const a = await atual();
      await assertFails(
        setDoc(
          doc(CTX[nome](), S1),
          setlistData({
            label: 'Noite',
            createdBy: a.createdBy,
            createdAt: a.createdAt,
            updatedBy: UID[nome],
          }),
        ),
      );
    });
  }

  it('edição do adminHaja não troca createdBy: negado', async () => {
    const a = await atual();
    await assertFails(
      setDoc(
        doc(CTX.adminHaja(), S1),
        setlistData({ createdBy: 'outro', createdAt: a.createdAt, updatedBy: 'm1' }),
      ),
    );
  });

  it('edição do adminHaja não troca createdAt: negado', async () => {
    const a = await atual();
    await assertFails(
      setDoc(
        doc(CTX.adminHaja(), S1),
        setlistData({ createdBy: a.createdBy, createdAt: serverTimestamp(), updatedBy: 'm1' }),
      ),
    );
  });

  it('exclui setlist do ministério (adminHaja): permite', async () => {
    await assertSucceeds(deleteDoc(doc(CTX.adminHaja(), S1)));
  });

  it('membro exclui setlist agendado do ministério: permite', async () => {
    await assertSucceeds(deleteDoc(doc(CTX.membroHaja(), S1)));
  });

  it('membro não exclui setlist realizado do ministério: negado', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), S2), setlistData({ date: '2000-01-01' }));
    });
    await assertFails(deleteDoc(doc(CTX.membroHaja(), S2)));
  });

  for (const nome of TODOS.filter((c) => c !== 'adminHaja' && c !== 'membroHaja')) {
    it(`não exclui setlist do ministério (${nome})`, async () => {
      await assertFails(deleteDoc(doc(CTX[nome](), S1)));
    });
  }
});

describe('consulta de grupo por uid (P1)', () => {
  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'ministries/hajaluz/members/ana'), { uid: 'ana', role: 'member' });
      await setDoc(doc(db, 'ministries/outro/members/bia'), { uid: 'bia', role: 'admin' });
      await setDoc(doc(db, 'ministries/outro/members/o1'), { uid: 'o1', role: 'member' });
      await setDoc(doc(db, 'ministries/outro/requests/ana'), { uid: 'ana', status: 'pending' });
      await setDoc(doc(db, 'ministries/outro/requests/bia'), { uid: 'bia', status: 'pending' });
      await setDoc(doc(db, 'users/ana'), { appAdmin: false, role: 'viewer' });
      await setDoc(doc(db, 'users/bia'), { appAdmin: false, role: 'viewer' });
    });
  });

  it('a pessoa lista só os próprios vínculos', async () => {
    const db = env.authenticatedContext('ana', {}).firestore();
    const snap = await assertSucceeds(
      getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'ana'))),
    );
    expect(snap.docs.map((d) => d.id)).toEqual(['ana']);
  });

  it('consulta de grupo sem filtro por uid é negada', async () => {
    const db = env.authenticatedContext('ana', {}).firestore();
    await assertFails(getDocs(collectionGroup(db, 'members')));
  });

  it('não lê vínculo nem pedido de outra pessoa por consulta de grupo', async () => {
    const db = env.authenticatedContext('ana', {}).firestore();
    await assertFails(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'bia'))));
    await assertFails(getDocs(query(collectionGroup(db, 'requests'), where('uid', '==', 'bia'))));
  });

  it('admin do ministério não lê vínculo de outro ministério por consulta de grupo', async () => {
    const db = env.authenticatedContext('m1', {}).firestore();
    await assertFails(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'o1'))));
  });

  it('deslogado não lê vínculo nem pedido por consulta de grupo', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'ana'))));
    await assertFails(getDocs(query(collectionGroup(db, 'requests'), where('uid', '==', 'ana'))));
  });

  it('a pessoa lê o próprio pedido por consulta de grupo', async () => {
    const db = env.authenticatedContext('ana', {}).firestore();
    const snap = await assertSucceeds(
      getDocs(query(collectionGroup(db, 'requests'), where('uid', '==', 'ana'))),
    );
    expect(snap.docs.map((d) => d.id)).toEqual(['ana']);
  });

  it('admin da app lê todos os vínculos e pedidos pendentes', async () => {
    const db = env.authenticatedContext('chefe', { appAdmin: true }).firestore();
    await assertSucceeds(getDocs(collectionGroup(db, 'members')));
    await assertSucceeds(
      getDocs(query(collectionGroup(db, 'requests'), where('status', '==', 'pending'))),
    );
  });

  it('users: a pessoa lê o próprio; admin da app lê todos; outra pessoa não', async () => {
    const ana = env.authenticatedContext('ana', {}).firestore();
    await assertSucceeds(getDoc(doc(ana, 'users/ana')));
    await assertFails(getDoc(doc(ana, 'users/bia')));
    const chefe = env.authenticatedContext('chefe', { appAdmin: true }).firestore();
    await assertSucceeds(getDoc(doc(chefe, 'users/bia')));
  });
});

describe('matriz de acesso (§4.4): lacunas', () => {
  // Token com hasMinistry e canUploadSong, mas sem documento de membro (removido ou nunca entrou).
  const tokenSemDoc = () =>
    env
      .authenticatedContext('x2', { role: 'admin', hasMinistry: true, canUploadSong: true })
      .firestore();

  it.each([['ministries/hajaluz/setlists/s1'], ['setlists/s1']])(
    'token com hasMinistry sem documento não lê %s',
    async (path) => {
      await assertFails(getDoc(doc(tokenSemDoc(), path)));
    },
  );

  it('token com hasMinistry sem documento não grava repertório', async () => {
    await assertFails(
      setDoc(
        doc(tokenSemDoc(), 'ministries/hajaluz/setlists/n9'),
        setlistData({ createdBy: 'x2', updatedBy: 'x2' }),
      ),
    );
  });

  it('raiz setlists negada até para membro da Haja Luz', async () => {
    const membro = env.authenticatedContext('m2', { hasMinistry: true }).firestore();
    await assertFails(getDoc(doc(membro, 'setlists/s1')));
  });

  it('deslogado não lê o catálogo nem a raiz de repertórios', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'songs/s1')));
    await assertFails(getDoc(doc(anon, 'setlists/s1')));
  });

  it('admin de A não grava repertório de B', async () => {
    await assertFails(
      setDoc(
        doc(CTX.adminHaja(), 'ministries/outro/setlists/x1'),
        setlistData({ createdBy: 'm1', updatedBy: 'm1' }),
      ),
    );
  });

  it('controle: admin de B grava repertório de B', async () => {
    await assertSucceeds(
      setDoc(
        doc(CTX.adminOutro(), 'ministries/outro/setlists/x2'),
        setlistData({ createdBy: 'o2', updatedBy: 'o2' }),
      ),
    );
  });

  // Token legado (só role), sem claims novas e sem documento de membro: removido não tem acesso.
  const tokenLegadoRemovido = () => env.authenticatedContext('ex', { role: 'admin' }).firestore();

  it('token legado removido não lê repertório do ministério', async () => {
    await assertFails(getDoc(doc(tokenLegadoRemovido(), 'ministries/hajaluz/setlists/s1')));
  });

  it('token legado removido não grava repertório do ministério', async () => {
    await assertFails(
      setDoc(
        doc(tokenLegadoRemovido(), 'ministries/hajaluz/setlists/n9'),
        setlistData({ createdBy: 'ex', updatedBy: 'ex' }),
      ),
    );
  });
});
