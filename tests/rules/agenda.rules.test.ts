import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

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

const H = 'ministries/hajaluz';
const db = (uid: string) => env.authenticatedContext(uid).firestore();
const ADMIN = 'm1';
const MEMBER = 'm2';
const OUTSIDER = 'o1'; // membro de outro ministério

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, `${H}/members/${ADMIN}`), { uid: ADMIN, role: 'admin' });
    await setDoc(doc(d, `${H}/members/${MEMBER}`), { uid: MEMBER, role: 'member', roles: [] });
    await setDoc(doc(d, `ministries/outro/members/${OUTSIDER}`), { uid: OUTSIDER, role: 'member' });
    await setDoc(doc(d, `${H}/roles/guitarra`), {
      name: 'Guitarra',
      createdBy: ADMIN,
      createdAt: Timestamp.now(),
    });
    await setDoc(doc(d, `${H}/schedules/s1`), {
      title: 'Culto',
      date: '2099-12-31',
      time: '19:00',
      createdBy: ADMIN,
      createdAt: Timestamp.now(),
    });
    await setDoc(doc(d, `${H}/schedules/s1/assignments/${MEMBER}_guitarra`), {
      memberId: MEMBER,
      roleId: 'guitarra',
      ministryId: 'hajaluz',
      scheduleId: 's1',
      date: '2099-12-31',
      status: 'pending',
      createdBy: ADMIN,
      createdAt: Timestamp.now(),
    });
  });
});

describe('members.roles', () => {
  it('admin do ministério atualiza só roles', async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });

  it('admin aceita lista vazia', async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: [] }));
  });

  it('nega roles com mais de 30 itens', async () => {
    const roles = Array.from({ length: 31 }, (_, i) => `f${i}`);
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles }));
  });

  it('nega roles que não é lista', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: 'guitarra' }));
  });

  it('nega admin alterando outro campo junto de roles (ex.: role)', async () => {
    await assertFails(
      updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: ['guitarra'], role: 'admin' }),
    );
  });

  it('nega membro editando o próprio roles', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });

  it('nega admin de outro ministério', async () => {
    await assertFails(updateDoc(doc(db(OUTSIDER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });

  it('nega criar member pelo cliente (continua fechado)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/members/novo`), { uid: 'novo', role: 'member', roles: [] }));
  });
});

describe('roles', () => {
  const novo = () => ({ name: 'Saxofonista', createdBy: ADMIN, createdAt: serverTimestamp() });

  it('membro lê as funções do ministério', async () => {
    await assertSucceeds(getDoc(doc(db(MEMBER), `${H}/roles/guitarra`)));
  });

  it('nega membro de outro ministério lendo as funções', async () => {
    await assertFails(getDoc(doc(db(OUTSIDER), `${H}/roles/guitarra`)));
  });

  it('admin cria função com id = nome normalizado', async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), novo()));
  });

  it('admin cria função com id composto (hífen)', async () => {
    await assertSucceeds(
      setDoc(doc(db(ADMIN), `${H}/roles/backing-vocal`), { ...novo(), name: 'Backing Vocal' }),
    );
  });

  it.each([
    ['maiúscula no id', 'Saxofonista'],
    ['acento no id', 'saxofonísta'],
    ['espaço no id', 'backing vocal'],
    ['underscore no id', 'backing_vocal'],
  ])('nega id com %s', async (_nome, id) => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/${id}`), novo()));
  });

  it('nega membro criando função', async () => {
    await assertFails(setDoc(doc(db(MEMBER), `${H}/roles/saxofonista`), novo()));
  });

  it('nega nome vazio ou maior que 40 caracteres', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/a`), { ...novo(), name: '' }));
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/b`), { ...novo(), name: 'x'.repeat(41) }));
  });

  it('nega campo extra (ex.: isDefault nesta entrega)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), isDefault: true }));
  });

  it('nega criar sem createdBy', async () => {
    const semAutor: Record<string, unknown> = novo();
    delete semAutor.createdBy;
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), semAutor));
  });
  it('nega createdBy de outra pessoa', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), createdBy: MEMBER }));
  });

  it('nega recriar função já existente (sem update)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { ...novo(), name: 'Guitarra 2' }));
  });

  it('nega update de função mesmo para admin (renomear = excluir e criar)', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { name: 'Violão' }));
  });

  it('admin apaga função', async () => {
    await assertSucceeds(deleteDoc(doc(db(ADMIN), `${H}/roles/guitarra`)));
  });

  it('nega membro apagando função', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), `${H}/roles/guitarra`)));
  });
});

describe('unavailability', () => {
  const path = (id: string) => `${H}/unavailability/${id}`;
  // createdBy é o uid de quem registrou; a regra exige que seja igual a memberId (= request.auth.uid).
  const body = (over: Record<string, unknown> = {}) => ({
    memberId: MEMBER, date: '2099-12-31', createdBy: MEMBER, createdAt: serverTimestamp(), ...over,
  });

  it('membro registra a própria indisponibilidade (id = memberId_date)', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
  });
  it('aceita motivo opcional de até 120 caracteres', async () => {
    await assertSucceeds(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'x'.repeat(120) })),
    );
  });
  it('nega motivo com mais de 120 caracteres', async () => {
    await assertFails(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'x'.repeat(121) })),
    );
  });
  it('nega registrar indisponibilidade em nome de outra pessoa', async () => {
    await assertFails(
      setDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-31`)), body({ memberId: ADMIN, createdBy: ADMIN })),
    );
  });
  it('nega admin registrando indisponibilidade de terceiro', async () => {
    await assertFails(setDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`)), body()));
  });
  it('nega id que não é memberId_date (ex.: id livre)', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path('livre')), body()));
  });
  it.each([['mês 13', '2099-13-01'], ['formato errado', '31/12/2099']])('nega data (%s)', async (_n, date) => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_${date}`)), body({ date })));
  });
  it('nega membro de outro ministério', async () => {
    await assertFails(setDoc(doc(db(OUTSIDER), path(`${OUTSIDER}_2099-12-31`)), body({ memberId: OUTSIDER, createdBy: OUTSIDER })));
  });
  it('nega createdBy diferente de memberId (mesmo sendo o próprio uid no auth)', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ createdBy: ADMIN })));
  });
  it('nega create sem createdBy', async () => {
    const semAutor: Record<string, unknown> = body();
    delete semAutor.createdBy;
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), semAutor));
  });
  it('nega campo extra fora do modelo', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ status: 'x' })));
  });
  it('nega duplicata do mesmo par (memberId, date): sem update', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'de novo' })));
  });
  it('nega update da própria indisponibilidade', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertFails(updateDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), { reason: 'x' }));
  });
  it('membro remove a própria indisponibilidade', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertSucceeds(deleteDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`))));
  });
  it('admin não remove indisponibilidade de terceiro', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(`${MEMBER}_2099-12-31`)), { memberId: MEMBER, date: '2099-12-31', createdBy: MEMBER, createdAt: Timestamp.now() });
    });
    await assertFails(deleteDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`))));
  });
  it('membro do ministério lê as indisponibilidades', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(`${ADMIN}_2099-12-30`)), { memberId: ADMIN, date: '2099-12-30', createdBy: ADMIN, createdAt: Timestamp.now() });
    });
    await assertSucceeds(getDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-30`))));
  });
  it('nega leitura de outro ministério', async () => {
    await assertFails(getDoc(doc(db(OUTSIDER), path(`${MEMBER}_2099-12-31`))));
  });
});
