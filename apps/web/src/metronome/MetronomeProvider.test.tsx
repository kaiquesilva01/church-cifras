import { act, render, renderHook, fireEvent, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import { type MetronomeTrack, useMetronomeContext } from './MetronomeContext';
import { MetronomeProvider } from './MetronomeProvider';

const AURORA: MetronomeTrack = { songId: 'a', title: 'Aurora', bpm: 120 };
const BRISA: MetronomeTrack = { songId: 'b', title: 'Brisa', bpm: 96 };

function setup(options: { createContext?: () => AudioContext } = {}) {
  const engine = {
    start: vi.fn(),
    update: vi.fn(),
    setVolume: vi.fn(),
    setTimbre: vi.fn(),
    playDetent: vi.fn(),
    stop: vi.fn(),
    dispose: vi.fn(),
  };
  const fake = new FakeAudioContext();
  const createContext = vi.fn(options.createContext ?? (() => fake.asContext()));
  const createMetronomeEngine = vi.fn(() => engine);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MetronomeProvider
      createContext={createContext}
      loadEngine={() => Promise.resolve({ createMetronomeEngine })}
      storage={{ getItem: () => null, setItem: () => undefined }}
    >
      {children}
    </MetronomeProvider>
  );
  const { result, unmount } = renderHook(() => useMetronomeContext(), { wrapper });
  const ctx = () => {
    if (!result.current) throw new Error('sem provider');
    return result.current;
  };
  return { engine, createContext, ctx, unmount };
}

describe('MetronomeProvider', () => {
  it('does nothing on toggle without a track', () => {
    const { ctx, createContext } = setup();
    act(() => ctx().toggle());
    expect(createContext).not.toHaveBeenCalled();
    expect(ctx().status).toBe('off');
  });

  it('starts at the tempo of the current track', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    expect(engine.start).toHaveBeenCalledWith(expect.objectContaining({ bpm: 120 }), 0.05);
  });

  it('does not start by itself when the track changes', () => {
    const { ctx, createContext } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().setTrack(BRISA));
    expect(createContext).not.toHaveBeenCalled();
    expect(ctx().status).toBe('off');
  });

  it('keeps going when the same song is opened again (same id and BPM)', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setTrack({ ...AURORA }));
    act(() => ctx().openSong('a', 120));
    expect(ctx().status).toBe('playing');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('keeps going when only the title changes', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setTrack({ ...AURORA, title: 'Aurora (nova versão)' }));
    expect(ctx().status).toBe('playing');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('stops when another song with a BPM becomes the current track', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setTrack(BRISA));
    await waitFor(() => expect(ctx().status).toBe('off'));
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('stops when the same song gets another BPM', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().setTrack({ ...AURORA, bpm: 100 }));
    await waitFor(() => expect(ctx().status).toBe('off'));
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });

  it('stops when a different song without BPM is opened', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('sem-bpm', undefined));
    await waitFor(() => expect(ctx().status).toBe('off'));
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(ctx().track).toEqual(AURORA);
  });

  it('stops and clears the track when the current song loses its BPM', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('a', undefined));
    await waitFor(() => expect(ctx().status).toBe('off'));
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(ctx().track).toBeNull();
  });

  it('clears the track when the current song loses its BPM while the metronome is off', () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().openSong('a', undefined));
    expect(ctx().track).toBeNull();
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('does nothing when opening a song while the metronome is off', () => {
    const { ctx, engine } = setup();
    act(() => ctx().openSong('sem-bpm', undefined));
    expect(ctx().status).toBe('off');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('keeps going on the Banda: starting there and reopening the same song do not stop it', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().openSong('sem-bpm', undefined));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('a', 120));
    expect(ctx().status).toBe('playing');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('keeps the error message when another song is opened after a failed start', async () => {
    const { ctx } = setup({
      createContext: () => {
        throw new Error('sem áudio');
      },
    });
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    expect(ctx().status).toBe('error');
    act(() => ctx().setTrack(BRISA));
    expect(ctx().status).toBe('error');
    act(() => ctx().openSong('sem-bpm', undefined));
    expect(ctx().status).toBe('error');
  });

  it('Parar stops, and the next tap starts again on the current track', async () => {
    const { ctx, engine, createContext } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().toggle());
    expect(ctx().status).toBe('off');
    expect(engine.stop).toHaveBeenCalledTimes(1);
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    expect(createContext).toHaveBeenCalledTimes(2);
    expect(engine.start).toHaveBeenLastCalledWith(expect.objectContaining({ bpm: 120 }), 0.05);
  });

  it('keeps openSong and toggle stable across unrelated state changes', () => {
    const { ctx } = setup();
    act(() => ctx().setTrack(AURORA));
    const { openSong, setTrack, setVolume, now } = ctx();
    const toggle = ctx().toggle;
    act(() => ctx().setVolume(0.3));
    expect(ctx().toggle).toBe(toggle);
    expect(ctx().openSong).toBe(openSong);
    expect(ctx().setTrack).toBe(setTrack);
    expect(ctx().setVolume).toBe(setVolume);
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
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    unmount();
    await waitFor(() => expect(engine.dispose).toHaveBeenCalled());
  });
});
