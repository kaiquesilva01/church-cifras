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
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it, expect } from 'vitest';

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
    await assertSucceeds(
      updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }),
    );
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

  it('membro muda só o próprio roles (#280)', async () => {
    await assertSucceeds(
      updateDoc(doc(db(MEMBER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }),
    );
    await assertFails(updateDoc(doc(db(MEMBER), `${H}/members/${ADMIN}`), { roles: ['guitarra'] }));
  });

  it('nega membro mudando o próprio papel, com ou sem roles', async () => {
    const mine = doc(db(MEMBER), `${H}/members/${MEMBER}`);
    await assertFails(updateDoc(mine, { role: 'admin' }));
    await assertFails(updateDoc(mine, { roles: ['guitarra'], role: 'admin' }));
  });

  it('nega ao membro roles com mais de 30 itens ou que não é lista', async () => {
    const mine = doc(db(MEMBER), `${H}/members/${MEMBER}`);
    await assertFails(updateDoc(mine, { roles: Array.from({ length: 31 }, (_, i) => `f${i}`) }));
    await assertFails(updateDoc(mine, { roles: 'guitarra' }));
  });

  it('nega a quem não é membro criar o próprio vínculo pelo roles', async () => {
    await assertFails(updateDoc(doc(db('x9'), `${H}/members/x9`), { roles: ['guitarra'] }));
    await assertFails(setDoc(doc(db('x9'), `${H}/members/x9`), { roles: ['guitarra'] }));
  });

  it('nega admin de outro ministério', async () => {
    await assertFails(
      updateDoc(doc(db(OUTSIDER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }),
    );
  });

  it('nega criar member pelo cliente (continua fechado)', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), `${H}/members/novo`), { uid: 'novo', role: 'member', roles: [] }),
    );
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

  it('nega membro de outro ministério criando ou apagando função', async () => {
    await assertFails(setDoc(doc(db(OUTSIDER), `${H}/roles/saxofonista`), novo()));
    await assertFails(deleteDoc(doc(db(OUTSIDER), `${H}/roles/guitarra`)));
  });

  it('nega nome vazio ou maior que 40 caracteres', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/a`), { ...novo(), name: '' }));
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/b`), { ...novo(), name: 'x'.repeat(41) }));
  });

  it('nega campo extra (ex.: isDefault nesta entrega)', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), isDefault: true }),
    );
  });

  it('nega criar sem createdBy', async () => {
    const semAutor: Record<string, unknown> = novo();
    delete semAutor.createdBy;
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), semAutor));
  });
  it('nega createdBy de outra pessoa', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), createdBy: MEMBER }),
    );
  });

  it('nega recriar função já existente', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { ...novo(), name: 'Guitarra 2' }),
    );
    // Com o mesmo nome também: senão a segunda criação trocaria a seção e o ícone sem avisar.
    await assertFails(
      setDoc(doc(db(ADMIN), `${H}/roles/guitarra`), {
        ...novo(),
        name: 'Guitarra',
        icon: 'violao',
      }),
    );
  });

  it('admin cria função com seção e ícone', async () => {
    await assertSucceeds(
      setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), {
        ...novo(),
        section: 'banda',
        icon: 'sopro',
      }),
    );
  });

  it.each([
    ['seção desconhecida', { section: 'palco' }],
    ['ícone desconhecido', { icon: 'https://exemplo/x.svg' }],
    ['ícone que não é texto', { icon: 7 }],
  ])('nega %s, ao criar e ao mudar', async (_nome, look) => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), ...look }));
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/roles/guitarra`), look));
  });

  it('admin muda seção e ícone de função criada antes dos campos', async () => {
    await assertSucceeds(
      updateDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { section: 'banda', icon: 'violao' }),
    );
  });

  it('nega mudar o nome junto com o ícone', async () => {
    await assertFails(
      updateDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { icon: 'violao', name: 'Violão' }),
    );
  });

  it('nega membro e pessoa de outro ministério mudando o ícone', async () => {
    for (const uid of [MEMBER, OUTSIDER]) {
      await assertFails(updateDoc(doc(db(uid), `${H}/roles/guitarra`), { icon: 'violao' }));
    }
  });

  it('nega mudar o nome da função mesmo para admin (renomear = excluir e criar)', async () => {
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
    memberId: MEMBER,
    date: '2099-12-31',
    createdBy: MEMBER,
    createdAt: serverTimestamp(),
    ...over,
  });

  // As mesmas consultas da tela: a própria (por memberId), a da equipe inteira e a de uma data.
  describe('leitura (#207)', () => {
    const own = (uid: string, who = uid) =>
      getDocs(query(collection(db(uid), `${H}/unavailability`), where('memberId', '==', who)));
    const all = (uid: string) => getDocs(collection(db(uid), `${H}/unavailability`));
    const onDate = (uid: string) =>
      getDocs(query(collection(db(uid), `${H}/unavailability`), where('date', '==', '2099-12-31')));
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        for (const uid of [ADMIN, MEMBER]) {
          await setDoc(
            doc(ctx.firestore(), path(`${uid}_2099-12-31`)),
            body({ memberId: uid, createdBy: uid, reason: 'Viagem' }),
          );
        }
      });
    });

    it('a pessoa lê a própria, por documento e pela lista', async () => {
      await assertSucceeds(getDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`))));
      expect((await assertSucceeds(own(MEMBER))).size).toBe(1);
    });
    it('membro não lê a de outra pessoa, por nenhuma consulta', async () => {
      await assertFails(getDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-31`))));
      await assertFails(own(MEMBER, ADMIN));
      await assertFails(all(MEMBER));
      await assertFails(onDate(MEMBER));
    });
    it('admin do ministério lê a de todos, inteira e por data', async () => {
      await assertSucceeds(getDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`))));
      expect((await assertSucceeds(all(ADMIN))).size).toBe(2);
      expect((await assertSucceeds(onDate(ADMIN))).size).toBe(2);
    });
    it('quem é de outro ministério não lê nada', async () => {
      await assertFails(getDoc(doc(db(OUTSIDER), path(`${MEMBER}_2099-12-31`))));
      await assertFails(all(OUTSIDER));
      await assertFails(own(OUTSIDER));
    });
    it('admin de outro ministério e admin da app sem vínculo não leem nada', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'ministries/outro/members/o2'), {
          uid: 'o2',
          role: 'admin',
        });
      });
      const appAdmin = env.authenticatedContext('app1', { appAdmin: true }).firestore();
      for (const d of [db('o2'), appAdmin]) {
        await assertFails(getDoc(doc(d, path(`${MEMBER}_2099-12-31`))));
        await assertFails(getDocs(collection(d, `${H}/unavailability`)));
      }
    });
    it('ninguém lê por consulta de grupo, que junta todos os ministérios', async () => {
      await assertFails(getDocs(collectionGroup(db(MEMBER), 'unavailability')));
      await assertFails(getDocs(collectionGroup(db(ADMIN), 'unavailability')));
    });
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
      setDoc(
        doc(db(MEMBER), path(`${ADMIN}_2099-12-31`)),
        body({ memberId: ADMIN, createdBy: ADMIN }),
      ),
    );
  });
  describe('registrada pelo admin (#263)', () => {
    const id = path(`${MEMBER}_2099-12-31`);
    const byAdmin = (over: Record<string, unknown> = {}) => body({ createdBy: ADMIN, ...over });
    const OTHER_ADMIN = 'adm2';
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const d = ctx.firestore();
        await setDoc(doc(d, `${H}/members/${OTHER_ADMIN}`), { uid: OTHER_ADMIN, role: 'admin' });
        await setDoc(doc(d, 'ministries/outro/members/o2'), { uid: 'o2', role: 'admin' });
      });
    });

    it('admin registra para outra pessoa do ministério, em nome dele', async () => {
      await assertSucceeds(setDoc(doc(db(ADMIN), id), byAdmin({ reason: 'Viagem' })));
    });
    it('nega admin registrando como se fosse a pessoa', async () => {
      await assertFails(setDoc(doc(db(ADMIN), id), body()));
    });
    it('nega para quem não é do ministério', async () => {
      await assertFails(
        setDoc(doc(db(ADMIN), path(`${OUTSIDER}_2099-12-31`)), byAdmin({ memberId: OUTSIDER })),
      );
    });
    it('nega admin de outro ministério e admin da app sem vínculo', async () => {
      const appAdmin = env.authenticatedContext('app1', { appAdmin: true }).firestore();
      await assertFails(setDoc(doc(db('o2'), id), body({ createdBy: 'o2' })));
      await assertFails(setDoc(doc(appAdmin, id), body({ createdBy: 'app1' })));
    });
    it('nega membro comum registrando para outra pessoa em nome próprio', async () => {
      await assertFails(
        setDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-31`)), body({ memberId: ADMIN })),
      );
    });
    it('quem registrou muda só o motivo e remove', async () => {
      const ref = doc(db(ADMIN), id);
      await assertSucceeds(setDoc(ref, byAdmin()));
      await assertSucceeds(updateDoc(ref, { reason: 'Trabalho' }));
      await assertFails(updateDoc(ref, { reason: 'x'.repeat(121) }));
      await assertFails(updateDoc(ref, { createdBy: MEMBER }));
      await assertSucceeds(deleteDoc(ref));
    });
    it('a pessoa muda o motivo e remove o que o admin registrou, sem trocar o autor', async () => {
      await assertSucceeds(setDoc(doc(db(ADMIN), id), byAdmin()));
      const ref = doc(db(MEMBER), id);
      await assertSucceeds(updateDoc(ref, { reason: 'Saúde' }));
      await assertFails(updateDoc(ref, { createdBy: MEMBER }));
      await assertSucceeds(deleteDoc(ref));
    });
    it('admin não grava por cima do que a pessoa registrou', async () => {
      await assertSucceeds(setDoc(doc(db(MEMBER), id), body()));
      await assertFails(setDoc(doc(db(ADMIN), id), byAdmin({ reason: 'x' })));
    });
    it('outro admin não muda nem remove', async () => {
      await assertSucceeds(setDoc(doc(db(ADMIN), id), byAdmin()));
      await assertFails(updateDoc(doc(db(OTHER_ADMIN), id), { reason: 'x' }));
      await assertFails(deleteDoc(doc(db(OTHER_ADMIN), id)));
    });
    it('quem deixou de ser admin não muda nem remove o que registrou', async () => {
      await assertSucceeds(setDoc(doc(db(ADMIN), id), byAdmin()));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `${H}/members/${ADMIN}`), { role: 'member' });
      });
      await assertFails(updateDoc(doc(db(ADMIN), id), { reason: 'x' }));
      await assertFails(deleteDoc(doc(db(ADMIN), id)));
    });
    it('grava um período de 31 dias num lote só', async () => {
      const d = db(ADMIN);
      const batch = writeBatch(d);
      for (let day = 1; day <= 31; day++) {
        const date = `2099-12-${String(day).padStart(2, '0')}`;
        batch.set(doc(d, path(`${MEMBER}_${date}`)), byAdmin({ date }));
      }
      await assertSucceeds(batch.commit());
    });
  });
  it('nega id que não é memberId_date (ex.: id livre)', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path('livre')), body()));
  });
  it.each([
    ['mês 13', '2099-13-01'],
    ['formato errado', '31/12/2099'],
  ])('nega data (%s)', async (_n, date) => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_${date}`)), body({ date })));
  });
  it('nega membro de outro ministério', async () => {
    await assertFails(
      setDoc(
        doc(db(OUTSIDER), path(`${OUTSIDER}_2099-12-31`)),
        body({ memberId: OUTSIDER, createdBy: OUTSIDER }),
      ),
    );
  });
  it('nega createdBy que não é quem está gravando', async () => {
    await assertFails(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ createdBy: ADMIN })),
    );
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
    await assertFails(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'de novo' })),
    );
  });
  it('a pessoa muda ou tira só o motivo da própria', async () => {
    const ref = doc(db(MEMBER), path(`${MEMBER}_2099-12-31`));
    await assertSucceeds(setDoc(ref, body()));
    await assertSucceeds(updateDoc(ref, { reason: 'x'.repeat(120) }));
    await assertSucceeds(updateDoc(ref, { reason: deleteField() }));
    await assertFails(updateDoc(ref, { reason: 'x'.repeat(121) }));
    await assertFails(updateDoc(ref, { reason: 7 }));
    await assertFails(updateDoc(ref, { date: '2099-12-30' }));
    await assertFails(updateDoc(ref, { reason: 'x', createdAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { extra: true }));
  });
  it('membro comum não muda o motivo do admin', async () => {
    const id = path(`${ADMIN}_2099-12-31`);
    await assertSucceeds(setDoc(doc(db(ADMIN), id), body({ memberId: ADMIN, createdBy: ADMIN })));
    await assertFails(updateDoc(doc(db(MEMBER), id), { reason: 'x' }));
  });
  it('ninguém muda o motivo do que a pessoa registrou, nem o admin', async () => {
    const id = path(`${MEMBER}_2099-12-31`);
    await assertSucceeds(setDoc(doc(db(MEMBER), id), body()));
    await assertFails(updateDoc(doc(db(ADMIN), id), { reason: 'x' }));
    await assertFails(updateDoc(doc(db(OUTSIDER), id), { reason: 'x' }));
  });
  it('grava um período de 31 dias num lote só', async () => {
    const d = db(MEMBER);
    const batch = writeBatch(d);
    for (let day = 1; day <= 31; day++) {
      const date = `2099-12-${String(day).padStart(2, '0')}`;
      batch.set(doc(d, path(`${MEMBER}_${date}`)), body({ date, reason: 'Viagem' }));
    }
    await assertSucceeds(batch.commit());
  });
  it('membro remove a própria indisponibilidade', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertSucceeds(deleteDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`))));
  });
  it('admin não remove o que a própria pessoa registrou', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(`${MEMBER}_2099-12-31`)), {
        memberId: MEMBER,
        date: '2099-12-31',
        createdBy: MEMBER,
        createdAt: Timestamp.now(),
      });
    });
    await assertFails(deleteDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`))));
  });
});

describe('schedules', () => {
  const sPath = (sid: string) => `${H}/schedules/${sid}`;
  const sBody = (over: Record<string, unknown> = {}) => ({
    title: 'Culto de domingo',
    date: '2099-12-31',
    time: '19:00',
    createdBy: ADMIN,
    createdAt: serverTimestamp(),
    ...over,
  });

  it('membro lê escalas do ministério', async () => {
    await assertSucceeds(getDoc(doc(db(MEMBER), sPath('s1'))));
  });
  it('nega leitura de escala de outro ministério', async () => {
    await assertFails(getDoc(doc(db(OUTSIDER), sPath('s1'))));
  });
  it('admin cria escala', async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), sPath('s2')), sBody()));
  });
  it('nega membro criando escala', async () => {
    await assertFails(setDoc(doc(db(MEMBER), sPath('s2')), sBody({ createdBy: MEMBER })));
  });
  it('nega membro de outro ministério criando, editando ou apagando escala', async () => {
    await assertFails(setDoc(doc(db(OUTSIDER), sPath('s2')), sBody({ createdBy: OUTSIDER })));
    await assertFails(updateDoc(doc(db(OUTSIDER), sPath('s1')), { title: 'x' }));
    await assertFails(deleteDoc(doc(db(OUTSIDER), sPath('s1'))));
  });
  it.each([
    ['título vazio', { title: '' }],
    ['título acima de 80', { title: 'x'.repeat(81) }],
    ['horário 25:00', { time: '25:00' }],
    ['horário sem zero à esquerda', { time: '9:00' }],
    ['data inválida', { date: '2099-13-01' }],
    ['campo extra', { foo: 1 }],
  ])('nega criar escala com %s', async (_n, over) => {
    await assertFails(setDoc(doc(db(ADMIN), sPath('s2')), sBody(over)));
  });
  it('admin muda título e horário', async () => {
    await assertSucceeds(
      updateDoc(doc(db(ADMIN), sPath('s1')), { title: 'Culto da noite', time: '20:00' }),
    );
  });
  it('nega admin mudando a data (imutável: atribuições guardam a cópia)', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), sPath('s1')), { date: '2099-12-30' }));
  });
  it('nega membro editando escala', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), sPath('s1')), { title: 'x' }));
  });
  it('admin apaga escala; membro não', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), sPath('s1'))));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), sPath('s1'))));
  });
});

describe('assignments', () => {
  const aPath = (memberId: string, roleId: string, sid = 's1') =>
    `${H}/schedules/${sid}/assignments/${memberId}_${roleId}`;
  const aBody = (over: Record<string, unknown> = {}) => ({
    memberId: MEMBER,
    roleId: 'guitarra',
    ministryId: 'hajaluz',
    scheduleId: 's1',
    date: '2099-12-31',
    status: 'pending',
    createdBy: ADMIN,
    createdAt: serverTimestamp(),
    ...over,
  });

  it('admin cria atribuição pending com id = memberId_roleId', async () => {
    // memberId é ADMIN aqui (não MEMBER) porque o beforeEach já seeda m2_guitarra
    // para os testes de update/RSVP/delete; usar o mesmo par (MEMBER, 'guitarra')
    // faria este create colidir com um doc existente e virar update.
    await assertSucceeds(
      setDoc(doc(db(ADMIN), aPath(ADMIN, 'guitarra')), aBody({ memberId: ADMIN })),
    );
  });
  it('admin cria atribuição de outro membro numa função nova (duas funções da mesma pessoa)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${H}/roles/baixo`), {
        name: 'Baixo',
        createdBy: ADMIN,
        createdAt: Timestamp.now(),
      });
    });
    await assertSucceeds(
      setDoc(doc(db(ADMIN), aPath(MEMBER, 'baixo')), aBody({ roleId: 'baixo' })),
    );
  });
  it('nega id que não é memberId_roleId', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/schedules/s1/assignments/livre`), aBody()));
  });
  it('nega atribuição já nascendo confirmed', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ status: 'confirmed' })),
    );
  });
  it('nega atribuição com date diferente da escala', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ date: '2099-12-30' })),
    );
  });
  it('nega atribuição com ministryId de outro ministério', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ ministryId: 'outro' })),
    );
  });
  it('nega atribuição com scheduleId diferente do caminho', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ scheduleId: 's9' })),
    );
  });
  it('nega função inexistente em roles/', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'violao')), aBody({ roleId: 'violao' })));
  });
  it('nega pessoa que não é membro do ministério', async () => {
    await assertFails(
      setDoc(doc(db(ADMIN), aPath('fantasma', 'guitarra')), aBody({ memberId: 'fantasma' })),
    );
  });
  it('nega membro criando atribuição', async () => {
    await assertFails(
      setDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), aBody({ createdBy: MEMBER })),
    );
  });
  it('nega admin recriando atribuição existente (createdAt novo na sobrescrita)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody()));
  });
  it('nega admin mudando status de terceiro', async () => {
    await assertFails(
      updateDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
      }),
    );
  });

  it('membro responde a própria atribuição: pending → confirmed com statusAt = request.time', async () => {
    await assertSucceeds(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('admin escalado responde a própria presença', async () => {
    await assertSucceeds(
      setDoc(doc(db(ADMIN), aPath(ADMIN, 'guitarra')), aBody({ memberId: ADMIN })),
    );
    await assertSucceeds(
      updateDoc(doc(db(ADMIN), aPath(ADMIN, 'guitarra')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('membro responde pending → absent', async () => {
    await assertSucceeds(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'absent',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('nega membro voltando para pending', async () => {
    await assertFails(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'pending',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('nega membro trocando confirmed por absent (já respondeu)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: Timestamp.now(),
      });
    });
    await assertFails(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'absent',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('nega membro alterando outro campo junto do RSVP (ex.: roleId)', async () => {
    await assertFails(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
        roleId: 'baixo',
      }),
    );
  });
  it('nega membro respondendo atribuição de outra pessoa', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), aPath(ADMIN, 'baixo')), {
        memberId: ADMIN,
        roleId: 'baixo',
        ministryId: 'hajaluz',
        scheduleId: 's1',
        date: '2099-12-31',
        status: 'pending',
        createdBy: ADMIN,
        createdAt: Timestamp.now(),
      });
    });
    await assertFails(
      updateDoc(doc(db(MEMBER), aPath(ADMIN, 'baixo')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
      }),
    );
  });
  it('nega membro com statusAt que não é o tempo do servidor', async () => {
    await assertFails(
      updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: Timestamp.fromDate(new Date('2000-01-01')),
      }),
    );
  });
  it('membro não apaga atribuição; admin apaga', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra'))));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra'))));
  });

  it('nega membro de outro ministério lendo, criando, respondendo ou apagando atribuição', async () => {
    await assertFails(getDoc(doc(db(OUTSIDER), aPath(MEMBER, 'guitarra'))));
    await assertFails(
      setDoc(doc(db(OUTSIDER), aPath(OUTSIDER, 'guitarra')), aBody({ memberId: OUTSIDER })),
    );
    await assertFails(
      updateDoc(doc(db(OUTSIDER), aPath(MEMBER, 'guitarra')), {
        status: 'confirmed',
        statusAt: serverTimestamp(),
      }),
    );
    await assertFails(deleteDoc(doc(db(OUTSIDER), aPath(MEMBER, 'guitarra'))));
  });

  it('membro lê as atribuições da escala (contadores da Agenda)', async () => {
    await assertSucceeds(getDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra'))));
  });
  it('consulta de grupo "Minha Escala": membro lista só as próprias atribuições', async () => {
    await assertSucceeds(
      getDocs(
        query(
          collectionGroup(db(MEMBER), 'assignments'),
          where('memberId', '==', MEMBER),
          where('ministryId', '==', 'hajaluz'),
        ),
      ),
    );
  });
  it('consulta de grupo "Minha Escala" a partir de uma data, como a tela faz', async () => {
    const mine = (date: string) =>
      getDocs(
        query(
          collectionGroup(db(MEMBER), 'assignments'),
          where('memberId', '==', MEMBER),
          where('ministryId', '==', 'hajaluz'),
          where('date', '>=', date),
        ),
      );
    expect((await assertSucceeds(mine('2000-01-01'))).size).toBeGreaterThan(0);
    expect((await assertSucceeds(mine('9999-01-01'))).size).toBe(0);
  });
  it('nega consulta de grupo sem filtrar pelo próprio memberId', async () => {
    await assertFails(getDocs(collectionGroup(db(MEMBER), 'assignments')));
  });
  it('nega consulta de grupo de membro de outro ministério (mesmo filtrando pelo próprio memberId)', async () => {
    await assertFails(
      getDocs(
        query(
          collectionGroup(db(OUTSIDER), 'assignments'),
          where('memberId', '==', OUTSIDER),
          where('ministryId', '==', 'hajaluz'),
        ),
      ),
    );
  });
  it('nega consulta de grupo de membro removido do ministério (atribuição antiga ainda existe)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `${H}/members/${MEMBER}`));
    });
    await assertFails(
      getDocs(
        query(
          collectionGroup(db(MEMBER), 'assignments'),
          where('memberId', '==', MEMBER),
          where('ministryId', '==', 'hajaluz'),
        ),
      ),
    );
  });
  it('nega consulta de grupo quando a pessoa mudou de ministério (sem vínculo com o ministryId da atribuição)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `${H}/members/${MEMBER}`));
      await setDoc(doc(ctx.firestore(), `ministries/outro/members/${MEMBER}`), {
        uid: MEMBER,
        role: 'member',
        roles: [],
      });
    });
    await assertFails(
      getDocs(
        query(
          collectionGroup(db(MEMBER), 'assignments'),
          where('memberId', '==', MEMBER),
          where('ministryId', '==', 'hajaluz'),
        ),
      ),
    );
  });

  /** Escala nova e atribuições no mesmo lote, como o cliente grava. */
  const commitScheduleWith = (pairs: Array<[memberId: string, roleId: string]>, date?: string) => {
    const firestore = db(ADMIN);
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, `${H}/schedules/s2`), {
      title: 'Culto de Natal',
      date: '2099-12-25',
      time: '18:00',
      createdBy: ADMIN,
      createdAt: serverTimestamp(),
    });
    for (const [memberId, roleId] of pairs) {
      batch.set(
        doc(firestore, aPath(memberId, roleId, 's2')),
        aBody({ memberId, roleId, scheduleId: 's2', date: date ?? '2099-12-25' }),
      );
    }
    return batch.commit();
  };

  /** `members` pessoas (p0, p1…) e `roles` funções (f0, f1…) cadastradas no ministério. */
  const seedTeam = (members: number, roles: number) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore();
      for (let i = 0; i < members; i++) {
        await setDoc(doc(d, `${H}/members/p${i}`), { uid: `p${i}`, role: 'member', roles: [] });
      }
      for (let i = 0; i < roles; i++) {
        await setDoc(doc(d, `${H}/roles/f${i}`), {
          name: `F${i}`,
          createdBy: ADMIN,
          createdAt: Timestamp.now(),
        });
      }
    });

  it('admin cria a escala e a atribuição no mesmo lote', async () => {
    await assertSucceeds(commitScheduleWith([[MEMBER, 'guitarra']]));
  });

  it('nega o lote inteiro se a data da atribuição difere da escala nova', async () => {
    await assertFails(commitScheduleWith([[MEMBER, 'guitarra']], '2099-12-26'));
  });

  // O Firestore aceita até 20 documentos distintos consultados pelas Rules por lote. O cliente divide
  // em lotes de até 15 pessoas e funções distintas (ASSIGNMENT_LOOKUPS_MAX, em apps/web).
  it('aceita o lote no limite do cliente: 8 pessoas em 7 funções', async () => {
    await seedTeam(8, 7);
    await assertSucceeds(
      commitScheduleWith(Array.from({ length: 8 }, (_, i) => [`p${i}`, `f${i % 7}`])),
    );
  });

  it('aceita o lote com todas as combinações de 8 pessoas em 7 funções (56 atribuições)', async () => {
    await seedTeam(8, 7);
    await assertSucceeds(
      commitScheduleWith(Array.from({ length: 56 }, (_, i) => [`p${i % 8}`, `f${i % 7}`])),
    );
  });

  it('nega a equipe grande num lote só: 12 pessoas em 8 funções', async () => {
    await seedTeam(12, 8);
    await assertFails(
      commitScheduleWith(Array.from({ length: 12 }, (_, i) => [`p${i}`, `f${i % 8}`])),
    );
  });

  it('admin apaga a escala e as atribuições no mesmo lote (desfazer do cliente)', async () => {
    const firestore = db(ADMIN);
    const batch = writeBatch(firestore);
    batch.delete(doc(firestore, aPath(MEMBER, 'guitarra')));
    batch.delete(doc(firestore, aPath(MEMBER, 'nunca-gravada')));
    batch.delete(doc(firestore, `${H}/schedules/s1`));
    await assertSucceeds(batch.commit());
  });

  it('com a escala apagada, ninguém cria atribuição nela', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), aPath(MEMBER, 'guitarra')));
    });
    // Controle: a mesma escrita passa enquanto a escala existe.
    await assertSucceeds(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody()));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), aPath(MEMBER, 'guitarra')));
      await deleteDoc(doc(ctx.firestore(), `${H}/schedules/s1`));
    });
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody()));
  });

  it('admin apaga atribuição que sobrou de uma escala já apagada; membro não', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), aPath(MEMBER, 'guitarra')), { memberId: MEMBER });
      await deleteDoc(doc(ctx.firestore(), `${H}/schedules/s1`));
    });
    await assertFails(deleteDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra'))));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra'))));
  });
});
