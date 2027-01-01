import { vi } from 'vitest';
import type { KeyName } from '@cifras/chords';
import type { CatalogApi } from '../catalog/catalogApi';
import type { ArrangementSummary, SongSummary, TextArrangementSummary } from '../catalog/types';

export function makeSong(overrides: Partial<SongSummary> & { id: string }): SongSummary {
  return {
    title: 'Título',
    titleNormalized: 'titulo',
    artistId: 'artista',
    artistName: 'Artista',
    keys: [],
    handmadeKeys: [],
    ...overrides,
  };
}

export const sampleSongs: SongSummary[] = [
  makeSong({
    id: 's1',
    title: 'Sonda-me',
    titleNormalized: 'sonda me',
    artistId: 'aline-barros',
    artistName: 'Aline Barros',
    keys: ['G', 'A'],
    handmadeKeys: ['G'],
  }),
  makeSong({
    id: 's2',
    title: 'Ressuscita-me',
    titleNormalized: 'ressuscita me',
    artistId: 'aline-barros',
    artistName: 'Aline Barros',
    keys: ['F#m'],
    handmadeKeys: ['F#m'],
  }),
  makeSong({
    id: 's3',
    title: 'Grande é o Senhor',
    titleNormalized: 'grande e o senhor',
    artistId: 'adhemar-de-campos',
    artistName: 'Adhemar de Campos',
    keys: ['D'],
    handmadeKeys: ['D'],
  }),
];

/** Arranjo de texto (#214): feito à mão, sem PDF. */
export function textArrangementFixture(key: KeyName): TextArrangementSummary {
  return {
    key,
    source: 'handmade',
    derivedFromKey: null,
    writer: 'text',
    text: `${key}\nLetra de exemplo`,
    collisions: 0,
  };
}

export function fakeCatalogApi(
  songs: SongSummary[] = sampleSongs,
  overrides: Partial<CatalogApi> = {},
): CatalogApi {
  return {
    subscribeSongs: (cb) => {
      cb(songs);
      return () => undefined;
    },
    subscribeArrangements: (songId, cb) => {
      const song = songs.find((s) => s.id === songId);
      const arrangements: ArrangementSummary[] = (song?.keys ?? []).map((key) => {
        const handmade = song?.handmadeKeys.includes(key) ?? false;
        return {
          key,
          source: handmade ? 'handmade' : 'generated',
          writer: handmade ? 'upload' : 'overlay',
          storagePath: `songs/${songId}/${key}-abc.pdf`,
          derivedFromKey: null,
          collisions: 0,
        };
      });
      cb(arrangements);
      return () => undefined;
    },
    subscribeLyrics: (cb) => {
      cb(new Map());
      return () => undefined;
    },
    findSong: vi.fn(() => Promise.resolve(null)),
    getArrangement: vi.fn(() =>
      Promise.resolve({
        source: 'handmade' as const,
        writer: 'upload' as const,
        storagePath: 'songs/s1/G-abc.pdf',
      }),
    ),
    newSongId: vi.fn(() => 'new-id'),
    uploadPdf: vi.fn(() => Promise.resolve('songs/new-id/G-x.pdf')),
    deleteFile: vi.fn(() => Promise.resolve()),
    createSongWithArrangement: vi.fn(() => Promise.resolve('new-id')),
    addArrangement: vi.fn(() => Promise.resolve()),
    createSongWithTextArrangement: vi.fn(() => Promise.resolve('new-id')),
    addTextArrangement: vi.fn(() => Promise.resolve()),
    replaceArrangement: vi.fn(() => Promise.resolve()),
    replaceTextArrangement: vi.fn(() => Promise.resolve()),
    createGeneratedArrangement: vi.fn(() => Promise.resolve()),
    updateSongMeta: vi.fn(() => Promise.resolve()),
    updateSongBpm: vi.fn(() => Promise.resolve()),
    deleteArrangement: vi.fn(() => Promise.resolve()),
    deleteSong: vi.fn(() => Promise.resolve()),
    getPdfBytes: vi.fn(() => Promise.resolve(new Uint8Array([37, 80, 68, 70]))),
    getPdfUrl: vi.fn((path: string) => Promise.resolve(`https://storage.test/${path}`)),
    ...overrides,
  };
}
