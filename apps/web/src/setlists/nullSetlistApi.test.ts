import { describe, expect, it, vi } from 'vitest';
import { createNullSetlistApi } from './nullSetlistApi';
import type { SetlistApi } from './setlistApi';

const api: SetlistApi = createNullSetlistApi();

describe('createNullSetlistApi', () => {
  it('leituras entregam vazio e devolvem cancelamento sem lançar', () => {
    const onList = vi.fn();
    const onDoc = vi.fn();
    const unsubList = api.subscribeSetlists(onList, vi.fn());
    const unsubDoc = api.subscribeSetlist('r1', onDoc, vi.fn());
    expect(onList).toHaveBeenCalledWith([]);
    expect(onDoc).toHaveBeenCalledWith({ setlist: null, fromCache: false });
    expect(() => unsubList()).not.toThrow();
    expect(() => unsubDoc()).not.toThrow();
  });

  it.each([
    ['createSetlist', () => api.createSetlist({ date: '2026-11-29', label: 'x', items: [] })],
    [
      'updateSetlistMeta',
      () => api.updateSetlistMeta('r1', { date: '2026-11-29', label: 'x', rehearsalAt: null }),
    ],
    ['linkSchedule', () => api.linkSchedule('r1', 's1')],
    ['applyOp', () => api.applyOp('r1', { type: 'remove', itemId: 'i1' } as never)],
    ['deleteSetlist', () => api.deleteSetlist('r1')],
  ])('escrita %s rejeita com a mensagem de sem ministério', async (_name, write) => {
    await expect(write()).rejects.toThrow('Sem ministério: nada a gravar.');
  });

  it('expõe todas as chaves da interface', () => {
    expect(Object.keys(api).sort()).toEqual(
      [
        'applyOp',
        'linkSchedule',
        'createSetlist',
        'deleteSetlist',
        'subscribeSetlist',
        'subscribeSetlists',
        'updateSetlistMeta',
      ].sort(),
    );
  });
});
