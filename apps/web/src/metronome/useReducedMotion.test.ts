import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useReducedMotion } from './useReducedMotion';

describe('useReducedMotion', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is false without matchMedia (jsdom) and follows the query when there is one', () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q === '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const { result: on } = renderHook(() => useReducedMotion());
    expect(on.current).toBe(true);
  });
});
