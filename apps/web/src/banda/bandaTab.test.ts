import { describe, expect, it, vi } from 'vitest';
import { BANDA_TAB_KEY, initialBandaTab, readStoredTab, writeStoredTab } from './bandaTab';

describe('bandaTab', () => {
  it('opens the tab of what is playing', () => {
    expect(
      initialBandaTab({ padPlaying: true, metronomePlaying: false, stored: 'metronomo' }),
    ).toBe('pad');
    expect(initialBandaTab({ padPlaying: false, metronomePlaying: true, stored: 'pad' })).toBe(
      'metronomo',
    );
  });

  it('with both playing, opens Metrônomo', () => {
    expect(initialBandaTab({ padPlaying: true, metronomePlaying: true, stored: 'pad' })).toBe(
      'metronomo',
    );
    expect(initialBandaTab({ padPlaying: true, metronomePlaying: true, stored: null })).toBe(
      'metronomo',
    );
  });

  it('with none playing, opens the last one used, and Pad the first time', () => {
    expect(
      initialBandaTab({ padPlaying: false, metronomePlaying: false, stored: 'metronomo' }),
    ).toBe('metronomo');
    expect(initialBandaTab({ padPlaying: false, metronomePlaying: false, stored: null })).toBe(
      'pad',
    );
  });

  it('reads and writes the tab on its own key, ignoring junk', () => {
    expect(BANDA_TAB_KEY).toBe('cifras.banda.aba.v1');
    const storage = { getItem: vi.fn(() => 'lixo'), setItem: vi.fn() };
    expect(readStoredTab(storage)).toBeNull();
    expect(readStoredTab(undefined)).toBeNull();
    writeStoredTab(storage, 'metronomo');
    expect(storage.setItem).toHaveBeenCalledWith(BANDA_TAB_KEY, 'metronomo');
  });
});
