import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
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
beforeEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const PATH = 'users/ana/state/onboarding';
const valid = () => ({ version: 1, step: 'welcome', done: false, updatedAt: serverTimestamp() });

describe('users/{uid}/state/onboarding (#280)', () => {
  it('a própria pessoa cria, muda e lê o seu', async () => {
    const mine = doc(db('ana'), PATH);
    await assertSucceeds(getDoc(mine));
    await assertSucceeds(setDoc(mine, valid()));
    await assertSucceeds(setDoc(mine, { ...valid(), step: 'next', done: true }));
    await assertSucceeds(getDoc(mine));
  });

  it('nega outra pessoa e quem não entrou', async () => {
    await assertFails(getDoc(doc(db('bia'), PATH)));
    await assertFails(setDoc(doc(db('bia'), PATH), valid()));
    const guest = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(guest, PATH)));
    await assertFails(setDoc(doc(guest, PATH), valid()));
  });

  it.each([
    ['campo a mais', { extra: 1 }],
    ['passo desconhecido', { step: 'fim' }],
    ['done que não é booleano', { done: 'sim' }],
    ['versão que não é inteiro', { version: '1' }],
    ['hora do cliente', { updatedAt: Timestamp.fromMillis(0) }],
  ])('nega %s', async (_name, change) => {
    await assertFails(setDoc(doc(db('ana'), PATH), { ...valid(), ...change }));
  });

  it('nega apagar, outro documento de state e o documento da conta', async () => {
    await assertSucceeds(setDoc(doc(db('ana'), PATH), valid()));
    await assertFails(deleteDoc(doc(db('ana'), PATH)));
    await assertFails(setDoc(doc(db('ana'), 'users/ana/state/outro'), valid()));
    await assertFails(setDoc(doc(db('ana'), 'users/ana'), { appAdmin: true }));
  });
});
