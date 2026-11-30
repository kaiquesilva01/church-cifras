import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPlaybackAudioSession } from './playbackSession';

afterEach(() => {
  delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
});

describe('requestPlaybackAudioSession', () => {
  it('sets type to playback when the API exists', () => {
    const session = { type: 'ambient' };
    Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
    requestPlaybackAudioSession();
    expect(session.type).toBe('playback');
  });

  it('does nothing when the API is absent', () => {
    expect(() => requestPlaybackAudioSession()).not.toThrow();
  });

  it('ignores a setter that throws', () => {
    const session = {
      set type(_: string) {
        throw new Error('refused');
      },
    };
    Object.defineProperty(navigator, 'audioSession', {
      value: session,
      configurable: true,
    });
    const spy = vi.fn();
    expect(() => {
      spy();
      requestPlaybackAudioSession();
    }).not.toThrow();
    expect(spy).toHaveBeenCalled();
  });
});
