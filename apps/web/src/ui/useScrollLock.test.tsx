import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollLock } from './useScrollLock';

const scrollTo = vi.fn();

beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal('scrollTo', scrollTo);
  vi.stubGlobal('scrollY', 320);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.style.scrollbarGutter = '';
  window.history.replaceState(null, '', '/');
});

describe('useScrollLock', () => {
  it('prende o fundo no ponto em que estava e o devolve ao sair', () => {
    const { unmount } = renderHook(() => useScrollLock());
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe('-320px');
    unmount();
    expect(document.body.style.position).toBe('');
    expect(document.body.style.top).toBe('');
    expect(scrollTo).toHaveBeenCalledWith(0, 320);
  });

  it('com barra de rolagem visível, guarda o lugar dela só enquanto prende', () => {
    vi.stubGlobal('innerWidth', 1280);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1265);
    document.documentElement.style.scrollbarGutter = 'auto';
    const { unmount } = renderHook(() => useScrollLock());
    expect(document.documentElement.style.scrollbarGutter).toBe('stable');
    unmount();
    expect(document.documentElement.style.scrollbarGutter).toBe('auto');
  });

  it('se a tela mudou, solta o fundo sem levar a rolagem para a nova', () => {
    const { unmount } = renderHook(() => useScrollLock());
    window.history.replaceState(null, '', '/repertorios/novo');
    unmount();
    expect(document.body.style.position).toBe('');
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
