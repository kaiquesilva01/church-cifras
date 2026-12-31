import { describe, expect, it } from 'vitest';
import {
  deleteArrangement,
  deleteSong,
  updateSongBpm,
  updateSongMeta,
  type AdminDeps,
} from './adminSongs';
import type { ArrangementInfo } from './arrangementInfo';

const NOW = new Date('2026-11-15T12:00:00Z');

function arr(key: string, source: 'handmade' | 'generated'): ArrangementInfo {
  const slug = key.replace('#', 's');
  return { slug, key, source, storagePath: `songs/s1/${slug}-x.pdf` };
}

// Texto (#214): handmade sem PDF, por isso sem caminho.
function txt(key: string): ArrangementInfo {
  return { slug: key.replace('#', 's'), key, source: 'handmade', storagePath: null };
}

function setup(
  opts: {
    song?: boolean;
    arrangements?: ArrangementInfo[];
    identityOwners?: string[];
    failFileDelete?: boolean;
    lyricsExists?: boolean;
  } = {},
) {
  const log: string[] = [];
  let guardCalls = 0;
  const updates: Array<[string, Record<string, unknown>]> = [];
  const bpmWrites: Array<[string, number | null, Date]> = [];
  const deps: AdminDeps = {
    getSong: async () => (opts.song === false ? null : { title: 'Old', artistName: 'Old' }),
    listArrangements: async () => opts.arrangements ?? [],
    deleteArrangementDoc: async (songId, slug) => {
      log.push(`doc:${songId}/${slug}`);
    },
    deleteArrangementGuarded: async (songId, decide) => {
      guardCalls += 1;
      const target = decide(opts.arrangements ?? []);
      log.push(`doc:${songId}/${target.slug}`);
      return target;
    },
    deleteSongDoc: async (songId) => {
      log.push(`song:${songId}`);
    },
    // Como o Admin SDK: apagar doc inexistente não falha.
    deleteLyricsDoc: async (songId) => {
      if (opts.lyricsExists === false) return;
      log.push(`lyrics:${songId}`);
    },
    deleteFile: async (path) => {
      if (opts.failFileDelete) throw new Error('boom');
      log.push(`file:${path}`);
    },
    findSongsByIdentity: async () => opts.identityOwners ?? [],
    updateSong: async (songId, data) => {
      updates.push([songId, data]);
    },
    setSongBpm: async (songId, bpm, updatedAt) => {
      bpmWrites.push([songId, bpm, updatedAt]);
    },
    now: () => NOW,
  };
  return { deps, log, updates, bpmWrites, guardCalls: () => guardCalls };
}

describe('updateSongBpm', () => {
  it('grava bpm e updatedAt pelo adaptador e não usa updateSong', async () => {
    const { deps, bpmWrites, updates } = setup();
    await expect(updateSongBpm(deps, { songId: 's1', bpm: 120 })).resolves.toEqual({
      songId: 's1',
    });
    expect(bpmWrites).toEqual([['s1', 120, NOW]]);
    expect(updates).toEqual([]);
  });

  it('aceita 40 e 220 e recusa 39 e 221', async () => {
    const { deps, bpmWrites } = setup();
    await updateSongBpm(deps, { songId: 's1', bpm: 40 });
    await updateSongBpm(deps, { songId: 's1', bpm: 220 });
    expect(bpmWrites.map(([, bpm]) => bpm)).toEqual([40, 220]);
    for (const bpm of [39, 221]) {
      await expect(updateSongBpm(deps, { songId: 's1', bpm })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
    expect(bpmWrites).toHaveLength(2);
  });

  it('recusa string, fração, NaN, Infinity e ausência', async () => {
    const { deps, bpmWrites } = setup();
    for (const bpm of ['120', 120.5, NaN, Infinity, undefined]) {
      await expect(updateSongBpm(deps, { songId: 's1', bpm })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
    expect(bpmWrites).toEqual([]);
  });

  it('null vai ao adaptador como null (apaga o campo)', async () => {
    const { deps, bpmWrites } = setup();
    await expect(updateSongBpm(deps, { songId: 's1', bpm: null })).resolves.toEqual({
      songId: 's1',
    });
    expect(bpmWrites).toEqual([['s1', null, NOW]]);
  });

  it('música inexistente é not-found e não grava', async () => {
    const { deps, bpmWrites } = setup({ song: false });
    await expect(updateSongBpm(deps, { songId: 's1', bpm: 120 })).rejects.toMatchObject({
      code: 'not-found',
    });
    expect(bpmWrites).toEqual([]);
  });

  it('songId inválido é invalid-argument, antes de checar a música', async () => {
    const { deps, bpmWrites } = setup();
    await expect(updateSongBpm(deps, { songId: '../x', bpm: 120 })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    expect(bpmWrites).toEqual([]);
  });
});

describe('updateSongMeta', () => {
  it('updates title and artist with normalized fields', async () => {
    const { deps, updates } = setup();
    await updateSongMeta(deps, {
      songId: 's1',
      title: ' Grande é o Senhor ',
      artistName: 'Adhemar',
    });
    expect(updates).toEqual([
      [
        's1',
        {
          title: 'Grande é o Senhor',
          artistName: 'Adhemar',
          titleNormalized: 'grande e o senhor',
          artistId: 'adhemar',
          updatedAt: NOW,
        },
      ],
    ]);
  });

  it('rejects empty normalized names', async () => {
    const { deps, updates } = setup();
    await expect(
      updateSongMeta(deps, { songId: 's1', title: '   ', artistName: 'A' }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(
      updateSongMeta(deps, { songId: 's1', title: 'T', artistName: '' }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(
      updateSongMeta(deps, { songId: 's1', title: 'x'.repeat(121), artistName: 'A' }),
    ).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(updates).toEqual([]);
  });

  it('rejects identity of another song', async () => {
    const { deps, updates } = setup({ identityOwners: ['s2'] });
    await expect(
      updateSongMeta(deps, { songId: 's1', title: 'T', artistName: 'A' }),
    ).rejects.toMatchObject({
      code: 'already-exists',
      message: 'Já existe uma música com esse nome e cantor.',
    });
    expect(updates).toEqual([]);
  });

  it('rejects when duplicates already exist, even if the song itself is listed', async () => {
    const { deps, updates } = setup({ identityOwners: ['s1', 's2'] });
    await expect(
      updateSongMeta(deps, { songId: 's1', title: 'T', artistName: 'A' }),
    ).rejects.toMatchObject({ code: 'already-exists' });
    expect(updates).toEqual([]);
  });

  it('allows keeping the same identity', async () => {
    const { deps, updates } = setup({ identityOwners: ['s1'] });
    await updateSongMeta(deps, { songId: 's1', title: 'OLD', artistName: 'old' });
    expect(updates).toHaveLength(1);
  });

  it('rejects a missing song', async () => {
    const { deps } = setup({ song: false });
    await expect(
      updateSongMeta(deps, { songId: 's1', title: 'T', artistName: 'A' }),
    ).rejects.toMatchObject({ code: 'not-found' });
  });
});

describe('deleteArrangement', () => {
  it('deletes a generated key and its file', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade'), arr('A', 'generated')] });
    await deleteArrangement(deps, { songId: 's1', key: 'A' });
    expect(log).toEqual(['doc:s1/A', 'file:songs/s1/A-x.pdf']);
  });

  it('deletes a handmade key when another handmade remains', async () => {
    const { deps, log } = setup({
      arrangements: [arr('G', 'handmade'), arr('F#', 'handmade'), arr('A', 'generated')],
    });
    await deleteArrangement(deps, { songId: 's1', key: 'F#' });
    expect(log).toEqual(['doc:s1/Fs', 'file:songs/s1/Fs-x.pdf']);
  });

  it('refuses deleting the last handmade while generated exist', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade'), arr('A', 'generated')] });
    await expect(deleteArrangement(deps, { songId: 's1', key: 'G' })).rejects.toMatchObject({
      code: 'failed-precondition',
      message: 'Não é possível apagar o último PDF feito à mão enquanto houver tons gerados.',
    });
    expect(log).toEqual([]);
  });

  it('deletes the last handmade when no generated exist', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade')] });
    await deleteArrangement(deps, { songId: 's1', key: 'G' });
    expect(log).toEqual(['doc:s1/G', 'file:songs/s1/G-x.pdf']);
  });

  it('keeps going when file delete fails', async () => {
    const { deps, log } = setup({
      arrangements: [arr('G', 'handmade'), arr('A', 'generated')],
      failFileDelete: true,
    });
    await expect(deleteArrangement(deps, { songId: 's1', key: 'A' })).resolves.toEqual({
      songId: 's1',
      key: 'A',
    });
    expect(log).toEqual(['doc:s1/A']);
  });

  it('rejects invalid input and missing keys', async () => {
    const { deps } = setup({ arrangements: [arr('G', 'handmade')] });
    await expect(deleteArrangement(deps, { songId: 's1', key: 'H' })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(deleteArrangement(deps, { songId: '../x', key: 'G' })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(deleteArrangement(deps, { songId: 's1', key: 'A' })).rejects.toMatchObject({
      code: 'not-found',
    });
  });
});

describe('deleteArrangement com texto (#214)', () => {
  it('apagar tom de texto apaga o doc e não chama deleteFile', async () => {
    const { deps, log } = setup({ arrangements: [txt('D'), arr('G', 'handmade')] });
    await deleteArrangement(deps, { songId: 's1', key: 'D' });
    expect(log).toEqual(['doc:s1/D']);
  });

  it('D23: PDF C + gerado E derivado de C + texto T: apagar C é negado, sem apagar doc nem arquivo', async () => {
    const { deps, log } = setup({
      arrangements: [arr('C', 'handmade'), arr('Am', 'generated'), txt('D')],
    });
    await expect(deleteArrangement(deps, { songId: 's1', key: 'C' })).rejects.toMatchObject({
      code: 'failed-precondition',
    });
    expect(log).toEqual([]);
  });

  it('D23: com um PDF feito à mão P no lugar de T, apagar C é permitido (comportamento atual)', async () => {
    const { deps, log } = setup({
      arrangements: [arr('C', 'handmade'), arr('Am', 'generated'), arr('G', 'handmade')],
    });
    await deleteArrangement(deps, { songId: 's1', key: 'C' });
    expect(log).toEqual(['doc:s1/C', 'file:songs/s1/C-x.pdf']);
  });
});

describe('deleteArrangement transactional guard', () => {
  it('decides inside the guarded delete, not from a separate listing', async () => {
    const { deps, log, guardCalls } = setup({
      arrangements: [arr('G', 'handmade'), arr('A', 'generated')],
    });
    deps.listArrangements = async () => {
      throw new Error('must not list outside the transaction');
    };
    await deleteArrangement(deps, { songId: 's1', key: 'A' });
    expect(guardCalls()).toBe(1);
    expect(log).toEqual(['doc:s1/A', 'file:songs/s1/A-x.pdf']);
  });
});

describe('deleteSong com texto (#214)', () => {
  it('apaga o texto sem arquivo e o PDF com arquivo', async () => {
    const { deps, log } = setup({ arrangements: [txt('D'), arr('G', 'handmade')] });
    await deleteSong(deps, { songId: 's1' });
    expect(log).toEqual([
      'doc:s1/D',
      'doc:s1/G',
      'file:songs/s1/G-x.pdf',
      'lyrics:s1',
      'song:s1',
    ]);
  });
});

describe('deleteSong', () => {
  it('deletes song with all arrangements and files', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade'), arr('A', 'generated')] });
    await deleteSong(deps, { songId: 's1' });
    expect(log).toEqual([
      'doc:s1/G',
      'file:songs/s1/G-x.pdf',
      'doc:s1/A',
      'file:songs/s1/A-x.pdf',
      'lyrics:s1',
      'song:s1',
    ]);
  });

  it('deleteSong also deletes the lyrics doc', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade')] });
    await deleteSong(deps, { songId: 's1' });
    const lyricsAt = log.indexOf('lyrics:s1');
    expect(lyricsAt).toBeGreaterThan(log.indexOf('doc:s1/G'));
    expect(lyricsAt).toBeLessThan(log.indexOf('song:s1'));
  });

  it('deleteSong is idempotent when there is no lyrics doc', async () => {
    const { deps, log } = setup({ lyricsExists: false, arrangements: [arr('G', 'handmade')] });
    await expect(deleteSong(deps, { songId: 's1' })).resolves.toEqual({ songId: 's1' });
    expect(log).toEqual(['doc:s1/G', 'file:songs/s1/G-x.pdf', 'song:s1']);
  });

  it('deleting a missing song is ok', async () => {
    const { deps, log } = setup({ song: false });
    await expect(deleteSong(deps, { songId: 's1' })).resolves.toEqual({ songId: 's1' });
    expect(log).toEqual(['lyrics:s1', 'song:s1']);
  });

  it('keeps going when a file delete fails', async () => {
    const { deps, log } = setup({ arrangements: [arr('G', 'handmade')], failFileDelete: true });
    await deleteSong(deps, { songId: 's1' });
    expect(log).toEqual(['doc:s1/G', 'lyrics:s1', 'song:s1']);
  });
});
