import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Anchor } from './beats';
import { useBeatLight } from './useBeatLight';

const anchor: Anchor = {
  start: 0,
  pattern: {
    bpm: 120,
    numerator: 4,
    denominator: 4,
    accents: [3, 1, 1, 1],
    subdivision: 'quarter',
  },
};

describe('useBeatLight', () => {
  // rAF controlado pelo teste: `frame()` executa o próximo quadro.
  let frame: (() => void) | null = null;
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
      frame = cb;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('writes the flash level on each frame when flashing is enabled', () => {
    const light = { current: document.createElement('span') };
    let t = 0;
    renderHook(() => useBeatLight({ anchor, active: true, enabled: true, now: () => t, light }));
    t = 0;
    frame?.();
    expect(Number(light.current.style.opacity)).toBeCloseTo(1);
    t = 0.2;
    frame?.();
    expect(Number(light.current.style.opacity)).toBe(0);
  });

  it('leaves the light at rest when flashing is disabled (flash off or reduced motion)', () => {
    const light = { current: document.createElement('span') };
    renderHook(() => useBeatLight({ anchor, active: true, enabled: false, now: () => 0, light }));
    expect(light.current.style.opacity).toBe('');
  });

  it('marks the current block in the beats container (no flash, only a marker)', () => {
    const beats = { current: document.createElement('div') };
    for (let i = 0; i < 4; i += 1) beats.current.appendChild(document.createElement('span'));
    renderHook(() =>
      useBeatLight({
        anchor,
        active: true,
        enabled: false,
        now: () => 0.6,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[1]?.getAttribute('data-current')).toBe('true');
    expect(beats.current.children[0]?.getAttribute('data-current')).toBeNull();
  });
});
