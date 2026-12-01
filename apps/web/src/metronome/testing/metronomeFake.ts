// Test double for the metronome context. Not imported by app code.
import { vi } from 'vitest';
import type { MetronomeContextValue } from '../MetronomeContext';
import { DEFAULT_PREFS } from '../prefs';

const DEFAULT_ACCENTS = [3, 1, 1, 1] as const;

export function metronomeFake(over: Partial<MetronomeContextValue> = {}): MetronomeContextValue {
  return {
    status: 'off',
    anchor: null,
    pattern: {
      bpm: 100,
      numerator: 4,
      denominator: 4,
      accents: DEFAULT_ACCENTS,
      subdivision: 'quarter',
    },
    origin: 'manual',
    track: null,
    playingSongId: null,
    manualBpm: 100,
    volume: 0.6,
    muted: false,
    prefs: { ...DEFAULT_PREFS },
    now: () => 0,
    toggle: vi.fn(),
    toggleFromSong: vi.fn(),
    setTrack: vi.fn(),
    openSong: vi.fn(),
    setBpm: vi.fn(),
    followTrack: vi.fn(),
    setNumerator: vi.fn(),
    setDenominator: vi.fn(),
    setMeter: vi.fn(),
    cycleAccent: vi.fn(),
    setSubdivision: vi.fn(),
    applyPreset: vi.fn(),
    reset: vi.fn(),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    setPrefs: vi.fn(),
    playDetent: vi.fn(),
    accents: DEFAULT_ACCENTS,
    ...over,
  };
}
