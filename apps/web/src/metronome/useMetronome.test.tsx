import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import {
  METRONOME_ERROR,
  METRONOME_VOLUME_KEY,
  readMetronomeVolume,
  useMetronome,
} from './useMetronome';

function fakeEngine() {
  return {
    start: vi.fn(),
    update: vi.fn(),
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
        bpm: 120,
        createContext,
        loadEngine: () => Promise.resolve({ createMetronomeEngine }),
      }),
    );

    act(() => result.current.toggle());
    expect(createContext).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(result.current.status).toBe('playing'));
    expect(engine.start).toHaveBeenCalledWith(expect.objectContaining({ bpm: 120 }), 0.05);
    expect(result.current.startTime).toBe(0.05);
  });

  it('stop fades out and frees the engine and context', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        bpm: 120,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );

    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.status).toBe('playing'));

    act(() => result.current.toggle());
    expect(result.current.status).toBe('off');
    expect(engine.stop).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(engine.dispose).toHaveBeenCalledTimes(1));
    expect(fake.closed).toBe(true);
  });

  it('stop fades the engine out and frees it', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        bpm: 120,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.status).toBe('playing'));
    act(() => result.current.stop());
    expect(result.current.status).toBe('off');
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('goes to error and closes the context when the engine does not load', async () => {
    const fake = new FakeAudioContext();
    const { result } = renderHook(() =>
      useMetronome({
        bpm: 120,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.reject(new Error('chunk falhou')),
      }),
    );

    act(() => result.current.toggle());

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
        bpm: 120,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine }),
      }),
    );

    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.status).toBe('playing'));

    const onGiveUp = createMetronomeEngine.mock.calls[0]?.[0].onGiveUp;
    act(() => onGiveUp?.());

    expect(result.current.status).toBe('error');
    expect(fake.closed).toBe(true);
  });

  it('keeps the volume under its own key', () => {
    const storage = { getItem: vi.fn(() => '0.3'), setItem: vi.fn() };
    const { result } = renderHook(() =>
      useMetronome({ bpm: 120, storage, createContext: () => new FakeAudioContext().asContext() }),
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
      useMetronome({ bpm: 120, storage, createContext: () => new FakeAudioContext().asContext() }),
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
        bpm: 120,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );

    act(() => result.current.toggle());
    await waitFor(() => expect(result.current.status).toBe('playing'));

    unmount();

    expect(engine.dispose).toHaveBeenCalledTimes(1);
    expect(fake.closed).toBe(true);
  });
});
