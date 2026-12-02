import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Anchor, createBeatScheduler, tempoNow } from './beats';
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

  it('after a live BPM increase the light stays on the old grid until its next click', () => {
    const scheduler = createBeatScheduler(0, { ...anchor.pattern, bpm: 60 });
    scheduler.takeUntil(0.6);
    const before = scheduler.anchor();
    const retimed = scheduler.retime({ ...anchor.pattern, bpm: 120 });
    const light = { current: document.createElement('span') };
    let t = 0.55;
    const { rerender } = renderHook(
      ({ a }: { a: Anchor }) =>
        useBeatLight({ anchor: a, active: true, enabled: true, now: () => t, light }),
      { initialProps: { a: before } },
    );
    rerender({ a: retimed });
    frame?.();
    expect(Number(light.current.style.opacity)).toBe(0);
    t = 0.6;
    frame?.();
    expect(Number(light.current.style.opacity)).toBe(0);
    t = 1.02;
    frame?.();
    expect(Number(light.current.style.opacity)).toBeCloseTo(0.5 * (1 - 0.02 / 0.12));
  });

  it('successive live drags keep the light on clicks the engine really schedules', () => {
    const scheduler = createBeatScheduler(0, { ...anchor.pattern, bpm: 60 });
    const light = { current: document.createElement('span') };
    let t = 0;
    const { rerender } = renderHook(
      ({ a }: { a: Anchor }) =>
        useBeatLight({ anchor: a, active: true, enabled: true, now: () => t, light }),
      { initialProps: { a: scheduler.anchor() } },
    );
    // Arrastes a cada 40 ms (menos que o lookahead); a cada passo o motor agenda o que cai antes
    // de `t + 0.12`, e a luz só pode piscar num tempo que já foi agendado.
    const scheduled = new Set<number>();
    let lit = 0;
    for (const [step, bpm] of [60, 90, 150, 200, 240, 180, 60, 120].entries()) {
      t = step * 0.04;
      for (const tempo of scheduler.takeUntil(t + 0.12, t))
        scheduled.add(Number(tempo.time.toFixed(6)));
      const next = scheduler.retime({ ...anchor.pattern, bpm });
      rerender({ a: next });
      frame?.();
      if (Number(light.current.style.opacity) > 0) {
        lit += 1;
        const tempo = tempoNow(next, t);
        expect(tempo).not.toBeNull();
        expect(scheduled.has(Number((tempo?.time ?? NaN).toFixed(6)))).toBe(true);
      }
    }
    expect(lit).toBeGreaterThan(0);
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

  function fourBeats() {
    const beats = { current: document.createElement('div') };
    for (let i = 0; i < 4; i += 1) beats.current.appendChild(document.createElement('button'));
    return beats;
  }

  it('flags the current block as flashing when flashing is on and the tempo flashes', () => {
    const beats = fourBeats();
    renderHook(() =>
      useBeatLight({
        anchor,
        active: true,
        enabled: true,
        now: () => 0.6,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[1]?.getAttribute('data-flash')).toBe('true');
    // O anel continua marcado; o CSS o esconde no bloco que pisca com barras preenchidas.
    expect(beats.current.children[1]?.getAttribute('data-current')).toBe('true');
    expect(beats.current.children[0]?.getAttribute('data-flash')).toBeNull();
  });

  it('does not flag data-flash when flashing is off, so the block keeps only the ring', () => {
    const beats = fourBeats();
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
    expect(beats.current.children[1]?.getAttribute('data-flash')).toBeNull();
  });

  it('does not flag data-flash on a tempo that does not flash above 180 BPM', () => {
    const beats = fourBeats();
    const fast: Anchor = { start: 0, pattern: { ...anchor.pattern, bpm: 240 } };
    renderHook(() =>
      useBeatLight({
        anchor: fast,
        active: true,
        enabled: true,
        now: () => 0.3,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    // 240 BPM em 4/4: o tempo 2 (0,25 s a 0,5 s) não pisca nem ganha anel (só o tempo 1 ganha)
    expect(beats.current.children[1]?.getAttribute('data-current')).toBeNull();
    expect(beats.current.children[1]?.getAttribute('data-flash')).toBeNull();
  });

  it('above 3 tempos per second only the tempo 1 gets the ring, with the flash switch off too', () => {
    const beats = fourBeats();
    const fast: Anchor = { start: 0, pattern: { ...anchor.pattern, bpm: 240 } };
    let t = 0.01;
    renderHook(() =>
      useBeatLight({
        anchor: fast,
        active: true,
        enabled: false,
        now: () => t,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[0]?.getAttribute('data-current')).toBe('true');
    t = 0.3;
    frame?.();
    expect(beats.current.children[0]?.getAttribute('data-current')).toBeNull();
    expect(beats.current.children[1]?.getAttribute('data-current')).toBeNull();
  });

  it('below the limit every tempo gets the ring, even with the flash switch off', () => {
    const beats = fourBeats();
    const t = 0.7;
    renderHook(() =>
      useBeatLight({
        anchor,
        active: true,
        enabled: false,
        now: () => t,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[1]?.getAttribute('data-current')).toBe('true');
    expect(beats.current.children[1]?.getAttribute('data-flash')).toBeNull();
  });

  it('a muted tempo that flashes keeps the ring together with data-flash', () => {
    const beats = fourBeats();
    const muted: Anchor = { start: 0, pattern: { ...anchor.pattern, accents: [3, 0, 1, 1] } };
    renderHook(() =>
      useBeatLight({
        anchor: muted,
        active: true,
        enabled: true,
        now: () => 0.6,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[1]?.getAttribute('data-flash')).toBe('true');
    expect(beats.current.children[1]?.getAttribute('data-current')).toBe('true');
  });
});
