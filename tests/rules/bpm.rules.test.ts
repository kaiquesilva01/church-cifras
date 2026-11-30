import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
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

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'songs/s1'), { title: 'Musica' });
  });
});

afterAll(async () => {
  await env.cleanup();
});

const memberDb = () => env.authenticatedContext('m1', { hasMinistry: true }).firestore();
const ministryAdminDb = () =>
  env.authenticatedContext('m1', { hasMinistry: true, canUploadSong: true }).firestore();

const songData = (over: Record<string, unknown> = {}) => ({
  title: 'Sonda-me',
  titleNormalized: 'sonda-me',
  artistId: 'aline-barros',
  artistName: 'Aline Barros',
  keys: [],
  handmadeKeys: [],
  createdBy: 'm1',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...over,
});

describe('songs.bpm nas Rules', () => {
  it('membro não grava bpm por update', async () => {
    await assertFails(updateDoc(doc(memberDb(), 'songs/s1'), { bpm: 120 }));
  });

  it('admin do ministério não grava bpm por update', async () => {
    await assertFails(updateDoc(doc(ministryAdminDb(), 'songs/s1'), { bpm: 120 }));
  });

  it('membro não cria música com bpm', async () => {
    await assertFails(setDoc(doc(memberDb(), 'songs/n1'), songData({ bpm: 120 })));
  });

  it('admin do ministério não cria música com bpm', async () => {
    await assertFails(setDoc(doc(ministryAdminDb(), 'songs/n1'), songData({ bpm: 120 })));
  });

  it('controle: admin do ministério cria música sem bpm', async () => {
    await assertSucceeds(setDoc(doc(ministryAdminDb(), 'songs/n2'), songData()));
  });
});
