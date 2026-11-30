import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  httpsCallable: vi.fn(),
  callFn: vi.fn(),
}));

vi.mock('firebase/functions', () => ({
  httpsCallable: m.httpsCallable,
}));

import type { FirebaseServices } from '../lib/firebase';
import { CallableError, GENERIC_MESSAGE } from '../ministries/callable';
import { createStatsApi, formatBytes } from './statsApi';

const functions = { kind: 'functions' };
const services = {
  loadFunctions: vi.fn(() => Promise.resolve(functions)),
} as unknown as FirebaseServices;

const RESULT = { general: null, ministry: null };

beforeEach(() => {
  m.callFn.mockReset();
  m.httpsCallable.mockReset();
  m.httpsCallable.mockReturnValue(m.callFn);
});

describe('formatBytes', () => {
  it('formata bytes, KB, MB e GB em pt-BR', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(264192)).toBe('258 KB');
    expect(formatBytes(65430938)).toBe('62,4 MB');
    expect(formatBytes(1395864371)).toBe('1,3 GB');
  });
});

describe('createStatsApi', () => {
  it('chama o callable getStats sem ministryId quando não há escolha', async () => {
    m.callFn.mockResolvedValue({ data: RESULT });
    const api = createStatsApi(services);
    await expect(api.getStats()).resolves.toEqual(RESULT);
    expect(m.httpsCallable).toHaveBeenCalledWith(functions, 'getStats');
    expect(m.callFn).toHaveBeenLastCalledWith({});
  });

  it('manda o ministryId quando o ministério é escolhido', async () => {
    m.callFn.mockResolvedValue({ data: RESULT });
    const api = createStatsApi(services);
    await api.getStats('hajaluz');
    expect(m.callFn).toHaveBeenLastCalledWith({ ministryId: 'hajaluz' });
  });

  it('manda scope: ministry junto com o ministryId, para pular os gerais', async () => {
    m.callFn.mockResolvedValue({ data: RESULT });
    const api = createStatsApi(services);
    await api.getStats('hajaluz', 'ministry');
    expect(m.callFn).toHaveBeenLastCalledWith({ ministryId: 'hajaluz', scope: 'ministry' });
  });

  it('ministryId vazio conta como sem ministério: nunca manda ministryId vazio nem scope', async () => {
    m.callFn.mockResolvedValue({ data: RESULT });
    const api = createStatsApi(services);
    await api.getStats('', 'ministry');
    expect(m.callFn).toHaveBeenLastCalledWith({});
  });

  it('nunca manda scope sem ministryId (o servidor recusa)', async () => {
    m.callFn.mockResolvedValue({ data: RESULT });
    const api = createStatsApi(services);
    await api.getStats(undefined, 'ministry');
    expect(m.callFn).toHaveBeenLastCalledWith({});
  });

  it('erro passa por callCallable: vira CallableError com a mensagem genérica', async () => {
    m.callFn.mockRejectedValue({ code: 'functions/internal', message: 'detalhe cru' });
    const api = createStatsApi(services);
    const error = await api.getStats().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CallableError);
    expect(error).toMatchObject({ message: GENERIC_MESSAGE });
  });
});
