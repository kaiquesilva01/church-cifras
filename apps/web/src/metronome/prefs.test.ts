import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, PREFS_KEY, readPrefs, writePrefs } from './prefs';

const storageWith = (raw: string | null) => ({ getItem: vi.fn(() => raw), setItem: vi.fn() });

describe('metronome prefs', () => {
  it('defaults to wood, click and flash on, and stays on the device key', () => {
    expect(PREFS_KEY).toBe('cifras.metronome.prefs.v1');
    expect(readPrefs(undefined)).toEqual(DEFAULT_PREFS);
    expect(DEFAULT_PREFS).toEqual({ timbre: 'wood', tick: true, flash: true });
  });

  it('keeps the valid fields and falls back per field', () => {
    const raw = JSON.stringify({ timbre: 'drum', tick: false, flash: 'sim' });
    expect(readPrefs(storageWith(raw))).toEqual({ timbre: 'drum', tick: false, flash: true });
    expect(readPrefs(storageWith('{quebrado'))).toEqual(DEFAULT_PREFS);
  });

  it('writes the whole object', () => {
    const storage = storageWith(null);
    writePrefs(storage, { timbre: 'soft', tick: false, flash: false });
    expect(storage.setItem).toHaveBeenCalledWith(
      PREFS_KEY,
      JSON.stringify({ timbre: 'soft', tick: false, flash: false }),
    );
  });
});
