import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import type { Pattern } from './pattern';
import {
  METRONOME_ERROR,
  METRONOME_VOLUME_KEY,
  readMetronomeVolume,
  useMetronome,
} from './useMetronome';

const P120: Pattern = {
  bpm: 120,
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1],
  subdivision: 'quarter',
};

function fakeEngine() {
  return {
    start: vi.fn((p: Pattern, at: number) => ({ start: at, pattern: p })),
    update: vi.fn((p: Pattern) => ({ start: 0.05, pattern: p })),
    setVolume: vi.fn(),
    setTimbre: vi.fn(),
    playDetent: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(),
  };
}

describe('useMetronome', () => {
  it('creates the context inside the tap, before any await', async () => {
    const fake = new FakeAudioContext();
    const createContext = vi.fn(() => fake.asContext());
    const engine = fakeEngine();
    const createMetronomeEngine = vi.fn(() => engine);
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext,
        loadEngine: () => Promise.resolve({ createMetronomeEngine }),
      }),
    );

    act(() => result.current.toggle(P120));
    expect(createContext).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(result.current.status).toBe('playing'));
    expect(engine.start).toHaveBeenCalledWith(P120, 0.05);
    expect(result.current.anchor).toEqual({ start: 0.05, pattern: P120 });
  });

  it('starts with the pattern given to toggle and exposes the anchor', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    expect(engine.start).toHaveBeenCalledWith(P120, 0.05);
    expect(result.current.anchor).toEqual({ start: 0.05, pattern: P120 });
  });

  it('update changes the pattern live and refreshes the anchor', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    const next = { ...P120, bpm: 90 };
    act(() => result.current.update(next));
    expect(engine.update).toHaveBeenCalledWith(next);
    expect(result.current.anchor?.pattern.bpm).toBe(90);
  });

  it('update does nothing while the metronome is off', () => {
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => new FakeAudioContext().asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.update({ ...P120, bpm: 90 }));
    expect(engine.update).not.toHaveBeenCalled();
    expect(result.current.anchor).toBeNull();
  });

  it('mute sets the engine to 0 and keeps the saved volume', async () => {
    const storage = { getItem: vi.fn(() => '0.4'), setItem: vi.fn() };
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        storage,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    act(() => result.current.setMuted(true));
    expect(engine.setVolume).toHaveBeenLastCalledWith(0);
    expect(result.current.muted).toBe(true);
    expect(result.current.volume).toBeCloseTo(0.4);
    expect(storage.setItem).not.toHaveBeenCalledWith(METRONOME_VOLUME_KEY, '0');
  });

  it('applies the timbre to the engine, now and when it is changed', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'digital',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    expect(engine.setTimbre).toHaveBeenLastCalledWith('digital');
    act(() => result.current.setTimbre('wood'));
    expect(engine.setTimbre).toHaveBeenLastCalledWith('wood');
  });

  it('playDetent reaches the engine only while it plays', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.playDetent());
    expect(engine.playDetent).not.toHaveBeenCalled();
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    act(() => result.current.playDetent());
    expect(engine.playDetent).toHaveBeenCalledTimes(1);
  });

  it('stop fades out and frees the engine and context', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );

    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));

    act(() => result.current.stop());
    expect(result.current.status).toBe('off');
    expect(result.current.anchor).toBeNull();
    expect(engine.stop).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(1));
    expect(fake.closed).toBe(true);
  });

  it('a second stop cancels the pending release before scheduling another one', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));

    const scheduled = vi.spyOn(globalThis, 'setTimeout');
    act(() => result.current.stop());
    const firstRelease = scheduled.mock.results.at(-1)?.value;
    const cleared = vi.spyOn(globalThis, 'clearTimeout');
    act(() => result.current.stop());
    expect(cleared).toHaveBeenCalledWith(firstRelease);
    scheduled.mockRestore();
    cleared.mockRestore();
  });

  it('toggle while playing stops the metronome', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    act(() => result.current.toggle(P120));
    expect(result.current.status).toBe('off');
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('goes to error and closes the context when the engine does not load', async () => {
    const fake = new FakeAudioContext();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.reject(new Error('chunk falhou')),
      }),
    );

    act(() => result.current.toggle(P120));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(fake.closed).toBe(true);
    expect(METRONOME_ERROR).toBe('Não foi possível ligar o metrônomo. Toque de novo.');
  });

  it('gives up through the engine onGiveUp and goes to error', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const createMetronomeEngine = vi.fn<(deps: { onGiveUp?: () => void }) => typeof engine>(
      () => engine,
    );
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine }),
      }),
    );

    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));

    const onGiveUp = createMetronomeEngine.mock.calls[0]?.[0].onGiveUp;
    act(() => onGiveUp?.());

    expect(result.current.status).toBe('error');
    expect(result.current.anchor).toBeNull();
    expect(fake.closed).toBe(true);
  });

  it('keeps the volume under its own key', () => {
    const storage = { getItem: vi.fn(() => '0.3'), setItem: vi.fn() };
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        storage,
        createContext: () => new FakeAudioContext().asContext(),
      }),
    );
    expect(result.current.volume).toBe(0.3);

    act(() => result.current.setVolume(0.2));

    expect(METRONOME_VOLUME_KEY).toBe('cifras.metronome.volume');
    expect(storage.setItem).toHaveBeenCalledWith('cifras.metronome.volume', '0.2');
    expect(result.current.volume).toBe(0.2);
  });

  it('keeps the new volume when the storage refuses to save it', () => {
    const storage = {
      getItem: () => null,
      setItem: vi.fn(() => {
        throw new DOMException('quota', 'QuotaExceededError');
      }),
    };
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        storage,
        createContext: () => new FakeAudioContext().asContext(),
      }),
    );

    expect(() => act(() => result.current.setVolume(0.2))).not.toThrow();
    expect(result.current.volume).toBe(0.2);
  });

  it('reads the saved volume with a 0.6 default for anything invalid', () => {
    expect(readMetronomeVolume({ getItem: () => '0.3' })).toBe(0.3);
    expect(readMetronomeVolume({ getItem: () => 'x' })).toBe(0.6);
    expect(readMetronomeVolume({ getItem: () => '1.5' })).toBe(0.6);
    expect(readMetronomeVolume({ getItem: () => null })).toBe(0.6);
    expect(readMetronomeVolume(undefined)).toBe(0.6);
  });

  it('unmounting disposes the engine and closes the context', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result, unmount } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );

    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));

    unmount();

    expect(engine.dispose).toHaveBeenCalledTimes(1);
    expect(fake.closed).toBe(true);
  });
});
