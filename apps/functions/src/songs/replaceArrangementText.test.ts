import { describe, expect, it, vi } from 'vitest';
import { replaceArrangementText, type ReplaceTextDeps } from './replaceArrangementText';

const NOW = new Date('2027-01-01T12:00:00Z');

function setup(
  existing: { source: string; storagePath?: string } | null = {
    source: 'generated',
    storagePath: 'songs/s1/Fs-old.pdf',
  },
  opts: { deleteFails?: boolean } = {},
) {
  const writes: Array<[string, string, Record<string, unknown>]> = [];
  const deleted: string[] = [];
  const deps: Pick<ReplaceTextDeps, 'replaceIfGenerated' | 'deleteFile' | 'now'> = {
    replaceIfGenerated: async (songId, slug, data) => {
      if (!existing) return 'missing';
      if (existing.source === 'handmade') return 'handmade';
      if (existing.storagePath !== undefined && existing.storagePath === data.storagePath) {
        return 'same-file';
      }
      writes.push([songId, slug, data]);
      return { previousPath: existing.storagePath as string };
    },
    deleteFile: async (path) => {
      if (opts.deleteFails) throw new Error('boom');
      deleted.push(path);
    },
    now: () => NOW,
  };
  return { deps, writes, deleted };
}

const input = {
  uid: 'u1',
  songId: 's1',
  key: 'F#',
  text: 'Tom: F#\n\n[Intro]\nF#  B',
  chordCount: 2,
};

describe('replaceArrangementText', () => {
  it('replaces generated with a text arrangement and deletes the old file', async () => {
    const { deps, writes, deleted } = setup();
    await expect(replaceArrangementText(deps, input)).resolves.toEqual({
      songId: 's1',
      key: 'F#',
    });
    expect(writes).toEqual([
      [
        's1',
        'Fs',
        {
          key: 'F#',
          source: 'handmade',
          derivedFromKey: null,
          writer: 'text',
          text: input.text,
          chordCount: 2,
          collisions: 0,
          createdBy: 'u1',
          createdAt: NOW,
        },
      ],
    ]);
    expect(writes[0]![2]).not.toHaveProperty('storagePath');
    expect(deleted).toEqual(['songs/s1/Fs-old.pdf']);
  });

  it('rejects invalid song id', async () => {
    const { deps, writes } = setup();
    for (const songId of ['.', '..', 'a b', 'a.b', 5]) {
      await expect(replaceArrangementText(deps, { ...input, songId })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
    expect(writes).toEqual([]);
  });

  it('rejects non-canonical key', async () => {
    const { deps } = setup();
    for (const key of ['H', 'f#', 'Fs', 7]) {
      await expect(replaceArrangementText(deps, { ...input, key })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
  });

  it('rejects empty text and text over 20000 characters', async () => {
    const { deps, writes } = setup();
    await expect(replaceArrangementText(deps, { ...input, text: '' })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(
      replaceArrangementText(deps, { ...input, text: 'a'.repeat(20_001) }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(writes).toEqual([]);
  });

  it('accepts text of exactly 20000 characters', async () => {
    const { deps, writes } = setup();
    await expect(
      replaceArrangementText(deps, { ...input, text: 'a'.repeat(20_000) }),
    ).resolves.toEqual({ songId: 's1', key: 'F#' });
    expect(writes).toHaveLength(1);
  });

  it('counts code points, not UTF-16 units, for the 20000-character limit', async () => {
    // Each emoji is 1 code point but 2 UTF-16 units; the client (textArrangement.ts) counts
    // code points with [...text].length, and the server must match it, not text.length.
    const { deps, writes } = setup();
    await expect(
      replaceArrangementText(deps, { ...input, text: '😀'.repeat(20_000) }),
    ).resolves.toEqual({ songId: 's1', key: 'F#' });
    expect(writes).toHaveLength(1);
  });

  it('rejects chordCount below 1 or non-integer', async () => {
    const { deps, writes } = setup();
    for (const chordCount of [0, -1, 1.5, '2']) {
      await expect(replaceArrangementText(deps, { ...input, chordCount })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
    expect(writes).toEqual([]);
  });

  it('not-found when the arrangement is missing', async () => {
    const { deps } = setup(null);
    await expect(replaceArrangementText(deps, input)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('failed-precondition when the arrangement is handmade', async () => {
    const { deps, writes } = setup({ source: 'handmade', storagePath: 'songs/s1/Fs-old.pdf' });
    await expect(replaceArrangementText(deps, input)).rejects.toMatchObject({
      code: 'failed-precondition',
    });
    expect(writes).toEqual([]);
  });

  it('keeps going when the old file delete fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { deps, writes } = setup(undefined, { deleteFails: true });
    await expect(replaceArrangementText(deps, input)).resolves.toEqual({
      songId: 's1',
      key: 'F#',
    });
    expect(writes).toHaveLength(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
