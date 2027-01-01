import { describe, expect, it, vi } from 'vitest';
import { makeSong } from '../test/fakeCatalogApi';
import { lookupUpload } from './lookupUpload';

const input = { title: 'Sonda-me', artist: 'Aline Barros', key: 'G' as const };
const generated = { source: 'generated' as const, writer: 'overlay' as const, storagePath: 'p' };
const handmade = { source: 'handmade' as const, writer: 'upload' as const, storagePath: 'p' };

describe('lookupUpload', () => {
  it('returns new-song when the song is not found', async () => {
    const api = { findSong: vi.fn(() => Promise.resolve(null)), getArrangement: vi.fn() };
    await expect(lookupUpload(api, input)).resolves.toEqual({
      decision: 'new-song',
      songId: null,
    });
    expect(api.getArrangement).not.toHaveBeenCalled();
  });

  it('looks up by normalized title and artist id', async () => {
    const api = {
      findSong: vi.fn(() => Promise.resolve(makeSong({ id: 's1' }))),
      getArrangement: vi.fn(() => Promise.resolve(null)),
    };
    await lookupUpload(api, input);
    expect(api.findSong).toHaveBeenCalledWith('sonda me', 'aline-barros');
    expect(api.getArrangement).toHaveBeenCalledWith('s1', 'G');
  });

  it('returns replace-generated for a generated key', async () => {
    const api = {
      findSong: vi.fn(() => Promise.resolve(makeSong({ id: 's1' }))),
      getArrangement: vi.fn(() => Promise.resolve(generated)),
    };
    await expect(lookupUpload(api, input)).resolves.toEqual({
      decision: 'replace-generated',
      songId: 's1',
    });
  });

  it('returns blocked for a handmade key', async () => {
    const api = {
      findSong: vi.fn(() => Promise.resolve(makeSong({ id: 's1' }))),
      getArrangement: vi.fn(() => Promise.resolve(handmade)),
    };
    await expect(lookupUpload(api, input)).resolves.toEqual({ decision: 'blocked', songId: 's1' });
  });

  it('rejects when the API fails', async () => {
    const api = {
      findSong: vi.fn(() => Promise.reject(new Error('offline'))),
      getArrangement: vi.fn(),
    };
    await expect(lookupUpload(api, input)).rejects.toThrow('offline');
  });
});
