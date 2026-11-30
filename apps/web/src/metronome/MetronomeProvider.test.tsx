import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import { type MetronomeTrack, useMetronomeContext } from './MetronomeContext';
import { MetronomeProvider } from './MetronomeProvider';

const AURORA: MetronomeTrack = { songId: 'a', title: 'Aurora', bpm: 120 };
const BRISA: MetronomeTrack = { songId: 'b', title: 'Brisa', bpm: 96 };

function setup() {
  const engine = { start: vi.fn(), setVolume: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
  const fake = new FakeAudioContext();
  const createContext = vi.fn(() => fake.asContext());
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
    expect(engine.start).toHaveBeenCalledWith(120, 0.05);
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
    act(() => ctx().openSong('a'));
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
    act(() => ctx().openSong('sem-bpm'));
    await waitFor(() => expect(ctx().status).toBe('off'));
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(ctx().track).toEqual(AURORA);
  });

  it('does nothing when opening a song while the metronome is off', () => {
    const { ctx, engine } = setup();
    act(() => ctx().openSong('sem-bpm'));
    expect(ctx().status).toBe('off');
    expect(engine.stop).not.toHaveBeenCalled();
  });

  it('keeps going on the Banda: starting there and reopening the same song do not stop it', async () => {
    const { ctx, engine } = setup();
    act(() => ctx().setTrack(AURORA));
    act(() => ctx().openSong('sem-bpm'));
    act(() => ctx().toggle());
    await waitFor(() => expect(ctx().status).toBe('playing'));
    act(() => ctx().openSong('a'));
    expect(ctx().status).toBe('playing');
    expect(engine.stop).not.toHaveBeenCalled();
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
    expect(engine.start).toHaveBeenLastCalledWith(120, 0.05);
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
