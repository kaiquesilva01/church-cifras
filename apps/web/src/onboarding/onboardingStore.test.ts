import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FirebaseServices } from '../lib/firebase';
import { createOnboardingStore, ONBOARDING_KEY } from './onboardingStore';

const fs = vi.hoisted(() => ({
  doc: vi.fn((...path: unknown[]) => path.slice(1).join('/')),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  serverTimestamp: () => 'agora',
}));
vi.mock('firebase/firestore', () => fs);

const services = { db: {} } as FirebaseServices;
const store = (hostname = 'louvor-hajaluz.web.app') =>
  createOnboardingStore(services, localStorage, hostname);
const found = (data?: object) => fs.getDoc.mockResolvedValue({ data: () => data });

beforeEach(() => {
  localStorage.clear();
  fs.getDoc.mockReset();
  fs.setDoc.mockReset().mockResolvedValue(undefined);
});

describe('onboardingStore', () => {
  it('conta sem registro começa nas boas-vindas', async () => {
    found();
    expect(await store().read('ana')).toEqual({ step: 'welcome', done: false });
  });

  it('retoma o passo gravado e ignora versão ou passo desconhecido', async () => {
    found({ version: 1, step: 'notices', done: false });
    expect(await store().read('ana')).toEqual({ step: 'notices', done: false });
    found({ version: 1, step: 'outro', done: false });
    expect((await store().read('ana')).step).toBe('welcome');
    found({ version: 0, step: 'next', done: true });
    expect(await store().read('ana')).toEqual({ step: 'welcome', done: false });
  });

  it('conclusão lida da conta fica lembrada no aparelho, só para aquela conta', async () => {
    found({ version: 1, step: 'next', done: true });
    await store().read('ana');
    expect(store().isDoneHere('ana')).toBe(true);
    expect(store().isDoneHere('bia')).toBe(false);
  });

  it('grava na conta e não lança quando a gravação falha', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fs.setDoc.mockRejectedValue(new Error('negado'));
    store().save('ana', { step: 'next', done: true });
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(fs.setDoc).toHaveBeenCalledWith('users/ana/state/onboarding', {
      version: 1,
      step: 'next',
      done: true,
      updatedAt: 'agora',
    });
    expect(store().isDoneHere('ana')).toBe(true);
    warn.mockRestore();
  });

  it('sem internet, desiste na hora em vez de esperar o SDK', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(store().read('ana')).rejects.toThrow('sem internet');
    expect(fs.getDoc).not.toHaveBeenCalled();
    onLine.mockRestore();
  });

  it('armazenamento inválido vale como não concluído', () => {
    localStorage.setItem(ONBOARDING_KEY, '{quebrado');
    expect(store().isDoneHere('ana')).toBe(false);
  });

  it('leitura negada só abre o onboarding no site de teste', async () => {
    fs.getDoc.mockRejectedValue({ code: 'permission-denied' });
    await expect(store().read('ana')).rejects.toEqual({ code: 'permission-denied' });
    expect((await store('louvor-hajaluz-teste.web.app').read('ana')).step).toBe('welcome');
  });
});
