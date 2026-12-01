import { act, render, renderHook, fireEvent, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import { useMetronomeContext } from './MetronomeContext';
import { MetronomeProvider } from './MetronomeProvider';
import type { Accent, Pattern } from './pattern';
import type { Preset } from './presets';
import type { TrackInfo } from './tempoState';

const AURORA: TrackInfo = { songId: 'a', title: 'Aurora', bpm: 120 };

const PRESET: Preset = {
  name: 'Balada',
  bpm: 72,
  numerator: 3,
  denominator: 4,
  accents: [3, 1, 1],
  subdivision: 'eighth',
};

function setup(options: { createContext?: () => AudioContext } = {}) {
  const engine = {
    start: vi.fn((p: Pattern, at: number) => ({ start: at, pattern: p })),
    update: vi.fn((p: Pattern) => ({ start: 0.05, pattern: p })),
    setVolume: vi.fn(),
    setTimbre: vi.fn(),
    playDetent: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(),
  };
  const fake = new FakeAudioContext();
  const createContext = vi.fn(options.createContext ?? (() => fake.asContext()));
  const createMetronomeEngine = vi.fn(() => engine);
  const storage = { getItem: () => null, setItem: vi.fn() };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MetronomeProvider
      createContext={createContext}
      loadEngine={() => Promise.resolve({ createMetronomeEngine })}
      storage={storage}
    >
      {children}
    </MetronomeProvider>
  );
  const { result, unmount } = renderHook(() => useMetronomeContext(), { wrapper });
  const ctx = () => {
    if (!result.current) throw new Error('sem provider');
    return result.current;
  };
  return { engine, createContext, ctx, unmount, storage };
}

describe('MetronomeProvider', () => {
  it('toggle plays the manual 100 BPM with no cifra', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    expect(ctx().pattern.bpm).toBe(100);
    expect(ctx().origin).toBe('manual');
    expect(engine.start).toHaveBeenCalledWith(expect.objectContaining({ bpm: 100 }), 0.05);
  });

  it('toggleFromSong starts following the cifra and marks playingSongId', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    expect(ctx().origin).toBe('cifra');
    expect(ctx().playingSongId).toBe('a');
    expect(engine.start).toHaveBeenCalledWith(expect.objectContaining({ bpm: 120 }), 0.05);
  });

  it('a manual BPM survives opening another cifra', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setBpm(90));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('b', 96));
    expect(ctx().status).toBe('playing');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('opening another cifra stops the followed clique', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('b', 96));
    expect(ctx().status).toBe('off');
    expect(ctx().playingSongId).toBeNull();
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('opening a cifra without BPM stops the followed clique and keeps its BPM as the track', async () => {
    const { ctx } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('a', undefined));
    expect(ctx().status).toBe('off');
    expect(ctx().track).toBeNull();
    expect(ctx().origin).toBe('manual');
    expect(ctx().manualBpm).toBe(120);
  });

  it('followTrack ("Usar da cifra") brings the cifra BPM back and keeps playing', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setBpm(90));
    expect(ctx().origin).toBe('manual');
    act(() => ctx().followTrack());
    expect(ctx().status).toBe('playing');
    expect(ctx().origin).toBe('cifra');
    expect(engine.update).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 120 }));
  });

  it('setBpm while playing updates the engine and keeps playing', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setBpm(90));
    expect(engine.update).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 90 }));
    expect(ctx().status).toBe('playing');
  });

  it('toggleFromSong on the cifra that is already playing it stops the clique', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().toggleFromSong(AURORA));
    expect(ctx().status).toBe('off');
    expect(ctx().playingSongId).toBeNull();
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('toggleFromSong while a manual metronome plays switches to the cifra BPM without restarting', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setBpm(90));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().toggleFromSong(AURORA));
    expect(ctx().status).toBe('playing');
    expect(ctx().origin).toBe('cifra');
    expect(ctx().playingSongId).toBe('a');
    expect(engine.update).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 120 }));
    expect(engine.start).toHaveBeenCalledTimes(1);
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('toggleFromSong on another cifra while following one switches to this cifra BPM live', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().toggleFromSong({ songId: 'b', title: 'Outra', bpm: 96 }));
    expect(ctx().status).toBe('playing');
    expect(ctx().playingSongId).toBe('b');
    expect(ctx().pattern.bpm).toBe(96);
    expect(engine.update).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 96 }));
    expect(engine.start).toHaveBeenCalledTimes(1);
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('toggleFromSong on a stopped metronome starts it with the cifra BPM', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setBpm(90));
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    expect(ctx().origin).toBe('cifra');
    expect(engine.start).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 120 }), 0.05);
  });

  it('setTrack with a changed BPM for the followed song stops the clique', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setTrack({ ...AURORA, bpm: 100 }));
    expect(ctx().status).toBe('off');
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('reset stops and goes back to 4/4, accents default, quarter and the cifra or 100 BPM', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setNumerator(7));
    act(() => ctx().setSubdivision('triplet'));
    act(() => ctx().reset());
    expect(ctx().status).toBe('off');
    expect(engine.stop).toHaveBeenCalled();
    expect(ctx().pattern).toEqual({
      bpm: 100,
      numerator: 4,
      denominator: 4,
      accents: [3, 1, 1, 1],
      subdivision: 'quarter',
    });
  });

  it('applyPreset sets the BPM, the meter and the subdivision', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().applyPreset(PRESET));
    expect(ctx().pattern).toEqual({
      bpm: 72,
      numerator: 3,
      denominator: 4,
      accents: [3, 1, 1],
      subdivision: 'eighth',
    });
    expect(engine.update).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 72 }));
  });

  it('applyPreset never leaves an accent outside 0 to 3 or a wrong block count', () => {
    const { ctx } = setup();
    // Preset vindo de fora do validador (dado corrompido): não pode chegar ao painel.
    const corrupt = { ...PRESET, numerator: 3, accents: [9, 2] as unknown as Accent[] };
    act(() => ctx().applyPreset(corrupt));
    expect(ctx().accents).toEqual([1, 2, 1]);
    expect(ctx().pattern.accents).toEqual([1, 2, 1]);
  });

  it('cycleAccent and setNumerator keep the accents in step with the meter', () => {
    const { ctx } = setup();
    act(() => ctx().setNumerator(5));
    expect(ctx().accents).toEqual([3, 1, 1, 1, 1]);
    act(() => ctx().cycleAccent(1));
    expect(ctx().accents[1]).toBe(0);
    act(() => ctx().setNumerator(2));
    expect(ctx().accents).toEqual([3, 0]);
  });

  it('setPrefs with timbre calls setTimbre; tick false makes playDetent a no-op', async () => {
    const { ctx, engine, storage } = setup();
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setPrefs({ timbre: 'digital' }));
    expect(engine.setTimbre).toHaveBeenLastCalledWith('digital');
    expect(storage.setItem).toHaveBeenCalled();
    act(() => ctx().playDetent());
    expect(engine.playDetent).toHaveBeenCalledTimes(1);
    act(() => ctx().setPrefs({ tick: false }));
    act(() => ctx().playDetent());
    expect(engine.playDetent).toHaveBeenCalledTimes(1);
  });

  it('keeps the error message when another cifra opens after a failure', async () => {
    const fake = new FakeAudioContext();
    const engine = {
      start: vi.fn(),
      update: vi.fn(),
      setVolume: vi.fn(),
      setTimbre: vi.fn(),
      playDetent: vi.fn(),
      stop: vi.fn(),
      dispose: vi.fn(),
    };
    const onGiveUp = { current: undefined as (() => void) | undefined };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MetronomeProvider
        createContext={() => fake.asContext()}
        loadEngine={() =>
          Promise.resolve({
            createMetronomeEngine: (deps: { onGiveUp: () => void }) => {
              onGiveUp.current = deps.onGiveUp;
              return engine;
            },
          } as never)
        }
        storage={{ getItem: () => null, setItem: () => undefined }}
      >
        {children}
      </MetronomeProvider>
    );
    const { result } = renderHook(() => useMetronomeContext(), { wrapper });
    act(() => result.current?.toggleFromSong(AURORA));
    await waitFor(() => expect(result.current?.status).toBe('playing'));
    act(() => onGiveUp.current?.());
    expect(result.current?.status).toBe('error');
    act(() => result.current?.openSong('b', 96));
    expect(result.current?.status).toBe('error');
  });

  it('keeps openSong, toggle and setVolume stable across unrelated state changes', () => {
    const { ctx } = setup();
    act(() => ctx().setTrack(AURORA));
    const { openSong, toggle, setVolume, setBpm, now } = ctx();
    act(() => ctx().setVolume(0.3));
    expect(ctx().openSong).toBe(openSong);
    expect(ctx().toggle).toBe(toggle);
    expect(ctx().setVolume).toBe(setVolume);
    expect(ctx().setBpm).toBe(setBpm);
    expect(ctx().now).toBe(now);
  });

  it('does not re-render consumers when the parent re-renders with nothing new', () => {
    const renders = vi.fn();
    function Consumer() {
      useMetronomeContext();
      renders();
      return null;
    }
    const fake = new FakeAudioContext();
    const createContext = () => fake.asContext();
    const storage = { getItem: () => null, setItem: () => undefined };
    const child = <Consumer />;
    function Host() {
      const [n, setN] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setN(n + 1)}>
            {`atualizar ${n}`}
          </button>
          <MetronomeProvider createContext={createContext} storage={storage}>
            {child}
          </MetronomeProvider>
        </>
      );
    }
    const { getByRole } = render(<Host />);
    const before = renders.mock.calls.length;
    fireEvent.click(getByRole('button'));
    expect(renders.mock.calls.length).toBe(before);
  });

  it('releases the engine when the provider unmounts (leaving the account or the app)', async () => {
    const { ctx, engine, unmount } = setup();
    act(() => ctx().toggleFromSong(AURORA));
    await waitFor(() => expect(ctx().status).toBe('playing'));
    unmount();
    await waitFor(() => expect(engine.dispose).toHaveBeenCalled());
  });

  it('renders without a provider as null', () => {
    const { result } = renderHook(() => useMetronomeContext());
    expect(result.current).toBeNull();
  });
});
