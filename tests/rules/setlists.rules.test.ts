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
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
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

const seed = {
  date: '2099-12-31',
  label: 'Domingo',
  items: [],
  expiresAt: Timestamp.fromDate(new Date('2026-12-23T03:00:00Z')),
  createdBy: 'm1',
  createdAt: Timestamp.fromDate(new Date('2026-11-16T00:00:00Z')),
  updatedBy: 'm1',
  updatedAt: Timestamp.fromDate(new Date('2026-11-16T00:00:00Z')),
};

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'ministries/hajaluz/members/m1'), { uid: 'm1', role: 'admin' });
    await setDoc(doc(db, 'ministries/hajaluz/members/m2'), { uid: 'm2', role: 'member' });
    await setDoc(doc(db, 'ministries/hajaluz/members/a1'), { uid: 'a1', role: 'admin' });
    await setDoc(doc(db, SL('existing')), seed);
  });
});

afterAll(async () => {
  await env.cleanup();
});

type Db = ReturnType<ReturnType<RulesTestEnvironment['authenticatedContext']>['firestore']>;

// Permissão vem do documento de membro em ministries/hajaluz/members, não do token.
const asUser = (uid: string): Db => env.authenticatedContext(uid, {}).firestore();
const memberDb = (): Db => asUser('m2'); // membro do ministério (documento role member)
// Admin do ministério: uid 'm1' tem o documento de membro com role admin.
const editorDb = (): Db => asUser('m1');
const viewerDb = (): Db => asUser('v1'); // sem vínculo
const adminDb = (): Db => asUser('a1'); // admin do ministério (role admin)
const anonDb = (): Db => env.unauthenticatedContext().firestore();
const SL = (id: string) => `ministries/hajaluz/setlists/${id}`;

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

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ songId: `s${i}`, key: 'G' }));

const updateData = (over: Record<string, unknown> = {}) => ({
  items: [{ songId: 's1', key: 'C' }],
  label: 'Noite',
  date: '2026-11-29',
  expiresAt: Timestamp.fromDate(new Date('2026-12-30T03:00:00Z')),
  updatedBy: 'm1',
  updatedAt: serverTimestamp(),
  ...over,
});

const existing = (db: Db) => doc(db, SL('existing'));

describe('setlists rules', () => {
  describe('read', () => {
    it.each([
      ['member', memberDb],
      ['admin', adminDb],
    ])('allows %s', async (_name, get) => {
      await assertSucceeds(getDoc(existing(get())));
    });

    it('denies viewer', async () => {
      await assertFails(getDoc(existing(viewerDb())));
    });

    it('denies anonymous', async () => {
      await assertFails(getDoc(existing(anonDb())));
    });
  });

  describe('create', () => {
    it('allows admin writing as the creator', async () => {
      await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData()));
    });
    it('allows member creating as himself', async () => {
      await assertSucceeds(
        setDoc(doc(memberDb(), SL('n1')), setlistData({ createdBy: 'm2', updatedBy: 'm2' })),
      );
    });
    it('denies member creating as another uid', async () => {
      await assertFails(
        setDoc(doc(memberDb(), SL('n1')), setlistData({ createdBy: 'm1', updatedBy: 'm2' })),
      );
    });
    it('allows admin', async () => {
      await assertSucceeds(
        setDoc(doc(adminDb(), SL('n1')), setlistData({ createdBy: 'a1', updatedBy: 'a1' })),
      );
    });
    it('denies viewer', async () => {
      await assertFails(
        setDoc(doc(viewerDb(), SL('n1')), setlistData({ createdBy: 'v1', updatedBy: 'v1' })),
      );
    });
    it('denies anonymous', async () => {
      await assertFails(setDoc(doc(anonDb(), SL('n1')), setlistData()));
    });
    it('allows empty items', async () => {
      await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData({ items: [] })));
    });
    it('allows 40 items', async () => {
      await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData({ items: items(40) })));
    });
    it('denies 41 items', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ items: items(41) })));
    });
    it('denies empty label', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ label: '' })));
    });
    it('allows 60-char label', async () => {
      await assertSucceeds(
        setDoc(doc(editorDb(), SL('n1')), setlistData({ label: 'a'.repeat(60) })),
      );
    });
    it('denies 61-char label', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ label: 'a'.repeat(61) })));
    });
    it('denies malformed date', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ date: '22/11/2026' })));
    });
    it('denies extra key', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ extra: 1 })));
    });
    it('denies missing key', async () => {
      const rest: Record<string, unknown> = setlistData();
      delete rest.label;
      await assertFails(setDoc(doc(editorDb(), SL('n1')), rest));
    });
    it('denies string expiresAt', async () => {
      await assertFails(
        setDoc(doc(editorDb(), SL('n1')), setlistData({ expiresAt: '2026-12-23' })),
      );
    });
    it('denies createdBy of another uid', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ createdBy: 'other' })));
    });
    it('denies updatedBy of another uid', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ updatedBy: 'other' })));
    });
    it('denies client-supplied createdAt', async () => {
      await assertFails(
        setDoc(doc(editorDb(), SL('n1')), setlistData({ createdAt: Timestamp.now() })),
      );
    });
    it('denies 101-char id', async () => {
      await assertFails(setDoc(doc(editorDb(), SL('x'.repeat(101))), setlistData()));
    });
    it.each([
      ['mês 13', '2026-13-01'],
      ['mês 00', '2026-00-10'],
      ['dia 00', '2026-11-00'],
      ['dia 32', '2026-11-32'],
    ])('denies %s', async (_name, date) => {
      await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ date })));
    });
    it('allows 2026-02-31 (limite conhecido: a regra confere só faixas, não o calendário)', async () => {
      await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData({ date: '2026-02-31' })));
    });
  });

  describe('update', () => {
    it('allows admin changing items, label, date and expiresAt', async () => {
      await assertSucceeds(updateDoc(existing(editorDb()), updateData()));
    });
    it('allows member changing agendado (label and date)', async () => {
      await assertSucceeds(updateDoc(existing(memberDb()), updateData({ updatedBy: 'm2' })));
    });
    it('denies member changing createdBy', async () => {
      await assertFails(
        updateDoc(existing(memberDb()), updateData({ updatedBy: 'm2', createdBy: 'other' })),
      );
    });
    it('denies viewer', async () => {
      await assertFails(updateDoc(existing(viewerDb()), updateData({ updatedBy: 'v1' })));
    });
    it('denies changing createdBy', async () => {
      await assertFails(updateDoc(existing(editorDb()), updateData({ createdBy: 'other' })));
    });
    it('denies changing createdAt', async () => {
      await assertFails(
        updateDoc(existing(editorDb()), updateData({ createdAt: serverTimestamp() })),
      );
    });
    it('denies updatedBy of another uid', async () => {
      await assertFails(updateDoc(existing(editorDb()), updateData({ updatedBy: 'other' })));
    });
    it('denies client-supplied updatedAt', async () => {
      await assertFails(
        updateDoc(existing(editorDb()), updateData({ updatedAt: Timestamp.now() })),
      );
    });
    it('denies 41 items', async () => {
      await assertFails(updateDoc(existing(editorDb()), updateData({ items: items(41) })));
    });
  });

  describe('delete', () => {
    it('allows member deleting agendado (seed 2099)', async () => {
      await assertSucceeds(deleteDoc(existing(memberDb())));
    });
    it('allows admin', async () => {
      await assertSucceeds(deleteDoc(existing(adminDb())));
    });
    it('denies viewer', async () => {
      await assertFails(deleteDoc(existing(viewerDb())));
    });
  });
});

describe('setlists rules: repertório realizado', () => {
  const PASSADO = SL('passado'); // date 2000-01-01: sempre realizado
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), PASSADO), { ...seed, date: '2000-01-01' });
      await setDoc(doc(ctx.firestore(), 'ministries/outro/members/o1'), {
        uid: 'o1',
        role: 'member',
      });
    });
  });
  it('denies member deleting realizado', async () => {
    await assertFails(deleteDoc(doc(memberDb(), PASSADO)));
  });
  it('allows admin deleting realizado', async () => {
    await assertSucceeds(deleteDoc(doc(editorDb(), PASSADO)));
  });
  it('denies member changing the date of realizado', async () => {
    await assertFails(
      updateDoc(doc(memberDb(), PASSADO), updateData({ updatedBy: 'm2', date: '2026-11-29' })),
    );
  });
  it('allows member changing only the label of realizado (date unchanged)', async () => {
    await assertSucceeds(
      updateDoc(
        doc(memberDb(), PASSADO),
        updateData({
          updatedBy: 'm2',
          date: '2000-01-01',
          label: 'Noite',
          expiresAt: seed.expiresAt,
        }),
      ),
    );
  });
  it('denies member changing expiresAt of realizado (sumiria da consulta)', async () => {
    await assertFails(
      updateDoc(
        doc(memberDb(), PASSADO),
        updateData({
          updatedBy: 'm2',
          date: '2000-01-01',
          label: 'Noite',
          expiresAt: Timestamp.fromDate(new Date('2000-01-02T03:00:00Z')),
        }),
      ),
    );
  });
  it('allows admin changing the date of realizado', async () => {
    await assertSucceeds(updateDoc(doc(editorDb(), PASSADO), updateData({ date: '2026-11-29' })));
  });
  it('denies member of another ministry: create, update and delete in hajaluz', async () => {
    const o1 = env.authenticatedContext('o1', {}).firestore();
    await assertFails(setDoc(doc(o1, SL('n1')), setlistData({ createdBy: 'o1', updatedBy: 'o1' })));
    await assertFails(updateDoc(doc(o1, PASSADO), updateData({ updatedBy: 'o1' })));
    await assertFails(deleteDoc(doc(o1, PASSADO)));
  });
  it('falha fechada: membro não muda a data nem apaga repertório gravado com 31/02', async () => {
    // 31/02 passa o formato, mas timestamp.date(2026, 2, 31) não é data válida: a avaliação falha ou normaliza, e nos dois casos a regra nega.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), SL('dataInvalida')), { ...seed, date: '2026-02-31' });
    });
    await assertFails(
      updateDoc(
        doc(memberDb(), SL('dataInvalida')),
        updateData({ updatedBy: 'm2', date: '2099-12-31' }),
      ),
    );
    await assertFails(deleteDoc(doc(memberDb(), SL('dataInvalida'))));
  });
});

describe('setlists rules: rehearsalAt e origin', () => {
  // Culto em 2026-11-22 (domingo). Janela do ensaio: de 2026-11-15 00:00 até 2026-11-23 00:00 (Brasília = UTC-3).
  const at = (iso: string) => Timestamp.fromDate(new Date(iso));

  it.each([
    ['sem os campos novos (repertório antigo)', {}],
    ['ensaio na quinta, 19:30 de Brasília', { rehearsalAt: at('2026-11-19T22:30:00Z') }],
    [
      'início da janela (7 dias antes, 00:00 de Brasília)',
      { rehearsalAt: at('2026-11-15T03:00:00Z') },
    ],
    ['último segundo do dia do culto', { rehearsalAt: at('2026-11-23T02:59:59Z') }],
    ['origem produção', { origin: 'producao' }],
    ['origem teste', { origin: 'teste' }],
  ])('allows admin with %s', async (_name, over) => {
    await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData(over)));
  });

  it.each([
    ['um segundo antes da janela', { rehearsalAt: at('2026-11-15T02:59:59Z') }],
    ['00:00 do dia seguinte ao culto (exclusivo)', { rehearsalAt: at('2026-11-23T03:00:00Z') }],
    ['texto em vez de timestamp', { rehearsalAt: '2026-11-19T22:30:00Z' }],
    ['rehearsalAt nulo', { rehearsalAt: null }],
    ['origem fora da lista', { origin: 'outro' }],
    ['origem nula', { origin: null }],
  ])('denies admin with %s', async (_name, over) => {
    await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData(over)));
  });

  it('denies viewer even with valid new fields', async () => {
    await assertFails(
      setDoc(
        doc(viewerDb(), SL('n1')),
        setlistData({
          createdBy: 'v1',
          updatedBy: 'v1',
          rehearsalAt: at('2026-11-19T22:30:00Z'),
          origin: 'teste',
        }),
      ),
    );
  });

  it('allows update adding rehearsalAt and origin (culto de updateData é 2026-11-29)', async () => {
    await assertSucceeds(
      updateDoc(
        existing(editorDb()),
        updateData({ rehearsalAt: at('2026-11-26T22:30:00Z'), origin: 'producao' }),
      ),
    );
  });

  it('allows update of a legacy setlist without the new fields', async () => {
    await assertSucceeds(updateDoc(existing(editorDb()), updateData()));
  });

  it.each([
    ['origem fora da lista', { origin: 'outro' }],
    ['origem nula', { origin: null }],
  ])('denies update with %s', async (_name, over) => {
    await assertFails(updateDoc(existing(editorDb()), updateData(over)));
  });

  it('denies update with rehearsalAt outside the window of the new date', async () => {
    await assertFails(
      updateDoc(existing(editorDb()), updateData({ rehearsalAt: at('2026-11-22T02:59:59Z') })),
    );
  });

  it('allows clearing rehearsalAt with deleteField() in an update', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), SL('comEnsaio')),
        setlistData({
          rehearsalAt: at('2026-11-19T22:30:00Z'),
          createdAt: at('2026-11-16T00:00:00Z'),
        }),
      );
    });
    await assertSucceeds(
      updateDoc(doc(editorDb(), SL('comEnsaio')), updateData({ rehearsalAt: deleteField() })),
    );
  });

  it('allows clearing rehearsalAt by omitting it in a full overwrite', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), SL('comEnsaio')),
        setlistData({
          rehearsalAt: at('2026-11-19T22:30:00Z'),
          createdAt: at('2026-11-16T00:00:00Z'),
        }),
      );
    });
    await assertSucceeds(
      setDoc(
        doc(editorDb(), SL('comEnsaio')),
        setlistData({ createdAt: at('2026-11-16T00:00:00Z') }),
      ),
    );
  });
});

describe('setlists rules: scheduleId (escala do repertório)', () => {
  const DIA = '2026-11-22';
  const linked = (over: Record<string, unknown> = {}) => setlistData({ scheduleId: 's1', ...over });
  const touch = (over: Record<string, unknown> = {}) => ({
    updatedBy: 'm2',
    updatedAt: serverTimestamp(),
    ...over,
  });
  const vinculado = (db: Db) => doc(db, SL('vinculado'));

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const schedule = { title: 'Culto', time: '19:30', createdBy: 'm1', createdAt: new Date() };
      const at = (path: string, date: string) => setDoc(doc(db, path), { ...schedule, date });
      await at('ministries/hajaluz/schedules/s1', DIA);
      await at('ministries/hajaluz/schedules/s2', DIA);
      await at('ministries/hajaluz/schedules/futura', '2099-12-31');
      await at('ministries/hajaluz/schedules/futura2', '2099-12-31');
      await at('ministries/outro/schedules/alheia', DIA);
      await setDoc(doc(db, SL('vinculado')), { ...seed, scheduleId: 'futura' });
    });
  });

  it('continua opcional: cria sem scheduleId', async () => {
    await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData()));
  });
  it('membro cria com a escala do mesmo dia', async () => {
    await assertSucceeds(
      setDoc(doc(memberDb(), SL('n1')), linked({ createdBy: 'm2', updatedBy: 'm2' })),
    );
  });
  it('cria a escala e o repertório dela no mesmo lote', async () => {
    const db = editorDb();
    const batch = writeBatch(db);
    batch.set(doc(db, 'ministries/hajaluz/schedules/nova'), {
      title: 'Culto',
      date: DIA,
      time: '19:30',
      createdBy: 'm1',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, SL('n1')), linked({ scheduleId: 'nova' }));
    await assertSucceeds(batch.commit());
  });
  it.each([
    ['escala que não existe', { scheduleId: 'sumiu' }],
    ['escala de outro ministério', { scheduleId: 'alheia' }],
    ['escala de outro dia', { scheduleId: 'futura' }],
    ['valor que não é texto', { scheduleId: 1 }],
    ['nulo', { scheduleId: null }],
    ['texto vazio', { scheduleId: '' }],
    ['caminho no lugar do id', { scheduleId: 's1/assignments/x' }],
  ])('nega criar com %s', async (_name, over) => {
    await assertFails(setDoc(doc(editorDb(), SL('n1')), linked(over)));
  });

  it('membro vincula um repertório que já existia', async () => {
    await assertSucceeds(updateDoc(existing(memberDb()), touch({ scheduleId: 'futura' })));
  });
  it('nega vincular um repertório existente à escala de outro dia', async () => {
    await assertFails(updateDoc(existing(memberDb()), touch({ scheduleId: 's1' })));
  });
  it('membro troca para outra escala do mesmo dia', async () => {
    await assertSucceeds(updateDoc(vinculado(memberDb()), touch({ scheduleId: 'futura2' })));
  });
  it('membro desfaz o vínculo', async () => {
    await assertSucceeds(updateDoc(vinculado(memberDb()), touch({ scheduleId: deleteField() })));
  });
  it('nega mudar a data e manter a escala do dia antigo', async () => {
    await assertFails(updateDoc(vinculado(memberDb()), touch({ date: '2099-12-30' })));
  });
  it('muda a data junto com a escala', async () => {
    await assertSucceeds(
      updateDoc(vinculado(adminDb()), touch({ updatedBy: 'a1', date: DIA, scheduleId: 's1' })),
    );
  });
  it('escala excluída: o repertório ainda aceita músicas', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'ministries/hajaluz/schedules/futura'));
    });
    await assertSucceeds(updateDoc(vinculado(memberDb()), touch({ items: items(2) })));
  });
  it('escala excluída: aceita rótulo novo no mesmo dia, mas não outro dia', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'ministries/hajaluz/schedules/futura'));
    });
    const db = memberDb();
    await assertSucceeds(updateDoc(vinculado(db), touch({ label: 'Noite', date: seed.date })));
    await assertFails(updateDoc(vinculado(db), touch({ date: '2099-12-30' })));
  });
  it.each([['sumiu'], ['alheia'], ['']])('nega trocar para a escala "%s"', async (scheduleId) => {
    await assertFails(updateDoc(vinculado(memberDb()), touch({ scheduleId })));
  });
  it('sobrescrever o documento inteiro também confere a escala', async () => {
    const whole = { ...seed, ...touch() };
    const db = memberDb();
    await assertFails(setDoc(vinculado(db), { ...whole, scheduleId: 's1' }));
    await assertSucceeds(setDoc(vinculado(db), { ...whole, scheduleId: 'futura2' }));
  });
  it('nega quem não é do ministério', async () => {
    await assertFails(
      setDoc(doc(viewerDb(), SL('n1')), linked({ createdBy: 'v1', updatedBy: 'v1' })),
    );
  });
});

describe('setlists rules: janela do ensaio em bordas de mês e de ano', () => {
  const at = (iso: string) => Timestamp.fromDate(new Date(iso));

  it.each([
    [
      'date 2026-03-07: início da janela (2026-02-28 00:00 de Brasília)',
      '2026-03-07',
      '2026-02-28T03:00:00Z',
    ],
    ['date 2026-01-02: início da janela no ano anterior', '2026-01-02', '2025-12-26T03:00:00Z'],
    ['date 2026-12-31: último segundo do dia do culto', '2026-12-31', '2027-01-01T02:59:59Z'],
  ])('allows admin with %s', async (_name, date, rehearsal) => {
    await assertSucceeds(
      setDoc(doc(editorDb(), SL('n1')), setlistData({ date, rehearsalAt: at(rehearsal) })),
    );
  });

  it.each([
    ['date 2026-03-07: um segundo antes do início', '2026-03-07', '2026-02-28T02:59:59Z'],
    [
      'date 2026-01-02: um segundo antes do início no ano anterior',
      '2026-01-02',
      '2025-12-26T02:59:59Z',
    ],
    [
      'date 2026-12-31: 00:00 de 2027-01-01 de Brasília (exclusivo)',
      '2026-12-31',
      '2027-01-01T03:00:00Z',
    ],
  ])('denies admin with %s', async (_name, date, rehearsal) => {
    await assertFails(
      setDoc(doc(editorDb(), SL('n1')), setlistData({ date, rehearsalAt: at(rehearsal) })),
    );
  });
});

describe('raiz setlists removida (#137)', () => {
  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'setlists/s1'), setlistData());
      await setDoc(doc(db, 'ministries/hajaluz/members/ana'), { uid: 'ana', role: 'member' });
      await setDoc(doc(db, 'ministries/hajaluz/members/chefe'), { uid: 'chefe', role: 'admin' });
      await setDoc(doc(db, 'ministries/outro/members/bia'), { uid: 'bia', role: 'member' });
    });
  });

  it('membro da Haja Luz lê a raiz: negado', async () => {
    await assertFails(getDoc(doc(env.authenticatedContext('ana', {}).firestore(), 'setlists/s1')));
  });

  it('membro de outro ministério não lê a raiz: negado', async () => {
    await assertFails(
      getDoc(doc(env.authenticatedContext('bia', { role: 'member' }).firestore(), 'setlists/s1')),
    );
  });

  it('token com role admin legado, sem vínculo na Haja Luz, não lê a raiz: negado', async () => {
    await assertFails(
      getDoc(doc(env.authenticatedContext('x', { role: 'admin' }).firestore(), 'setlists/s1')),
    );
  });

  it('deslogado não lê a raiz: negado', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'setlists/s1')));
  });

  it('ninguém grava na raiz, nem admin da Haja Luz: negado', async () => {
    const db = env.authenticatedContext('chefe', { role: 'admin' }).firestore();
    await assertFails(setDoc(doc(db, 'setlists/novo'), setlistData()));
    await assertFails(updateDoc(doc(db, 'setlists/s1'), { label: 'x' }));
    await assertFails(deleteDoc(doc(db, 'setlists/s1')));
  });
});
