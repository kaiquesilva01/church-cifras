import { describe, expect, it, vi } from 'vitest';
import {
  ArrangementExistsError,
  createCatalogApi,
  readArrangement,
  saveUpload,
  toSongSummary,
  type CatalogApi,
} from './catalogApi';
import type { UploadPlan } from './types';

const httpsCallableMock = vi.hoisted(() => vi.fn());
vi.mock('firebase/functions', () => ({ httpsCallable: httpsCallableMock }));

const getDocMock = vi.hoisted(() => vi.fn());
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(() => ({})),
  getDoc: getDocMock,
  getDocs: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

function fakeApi(overrides: Partial<CatalogApi> = {}): CatalogApi {
  return {
    createSongWithTextArrangement: vi.fn(() => Promise.resolve('s1')),
    addTextArrangement: vi.fn(() => Promise.resolve()),
    subscribeSongs: vi.fn(() => () => undefined),
    subscribeArrangements: vi.fn(() => () => undefined),
    subscribeLyrics: vi.fn((cb: (l: Map<string, string>) => void) => {
      cb(new Map());
      return () => undefined;
    }),
    findSong: vi.fn(() => Promise.resolve(null)),
    getArrangement: vi.fn(() => Promise.resolve(null)),
    newSongId: vi.fn(() => 'song1'),
    uploadPdf: vi.fn((songId: string) => Promise.resolve(`songs/${songId}/G-abc.pdf`)),
    deleteFile: vi.fn(() => Promise.resolve()),
    createSongWithArrangement: vi.fn((input) => Promise.resolve(input.songId)),
    addArrangement: vi.fn(() => Promise.resolve()),
    replaceArrangement: vi.fn(() => Promise.resolve()),
    replaceTextArrangement: vi.fn(() => Promise.resolve()),
    createGeneratedArrangement: vi.fn(() => Promise.resolve()),
    updateSongMeta: vi.fn(() => Promise.resolve()),
    updateSongBpm: vi.fn(() => Promise.resolve()),
    deleteArrangement: vi.fn(() => Promise.resolve()),
    deleteSong: vi.fn(() => Promise.resolve()),
    getPdfBytes: vi.fn(() => Promise.resolve(new Uint8Array([37, 80, 68, 70]))),
    getPdfUrl: vi.fn(() => Promise.resolve('https://x')),
    ...overrides,
  };
}

const file = new Blob(['%PDF'], { type: 'application/pdf' });
const base = { file, key: 'G' as const, chordCount: 12 };

describe('toSongSummary: handmadePdfKeys', () => {
  it('lê handmadePdfKeys quando existe', () => {
    expect(toSongSummary('s1', { handmadeKeys: ['A', 'G'], handmadePdfKeys: ['G'] })).toMatchObject(
      { handmadePdfKeys: ['G'] },
    );
  });

  it('omite handmadePdfKeys quando o documento não tem o campo', () => {
    expect('handmadePdfKeys' in toSongSummary('s1', { handmadeKeys: ['G'] })).toBe(false);
  });
});

describe('replaceTextArrangement', () => {
  it('chama a callable replaceArrangementText com songId, key, text e chordCount', async () => {
    const callable = vi.fn(() => Promise.resolve({ data: undefined }));
    httpsCallableMock.mockReturnValueOnce(callable);
    const functions = {} as never;
    const api = createCatalogApi({
      app: {} as never,
      auth: {} as never,
      db: {} as never,
      loadStorage: vi.fn(),
      loadFunctions: vi.fn(() => Promise.resolve(functions)),
    });
    await api.replaceTextArrangement('s1', { key: 'G', text: 'G\nLetra', chordCount: 1 });
    expect(httpsCallableMock).toHaveBeenCalledWith(functions, 'replaceArrangementText');
    expect(callable).toHaveBeenCalledWith({
      songId: 's1',
      key: 'G',
      text: 'G\nLetra',
      chordCount: 1,
    });
  });
});

describe('toSongSummary: bpm', () => {
  it('lê um bpm válido', () => {
    expect(toSongSummary('s1', { title: 'T', bpm: 120 })).toMatchObject({ id: 's1', bpm: 120 });
  });

  it('ignora bpm inválido, que vira undefined', () => {
    for (const bpm of ['120', 120.5, 39, 221, null]) {
      expect(toSongSummary('s1', { bpm }).bpm).toBeUndefined();
    }
  });

  it('sem bpm, o campo não existe no resumo', () => {
    expect('bpm' in toSongSummary('s1', {})).toBe(false);
  });
});

describe('saveUpload', () => {
  it('saveUpload creates song and arrangement', async () => {
    const api = fakeApi();
    const plan: UploadPlan = {
      ...base,
      action: 'new-song',
      title: 'Sonda-me',
      artistName: 'Aline',
      lyrics: '',
    };
    await expect(saveUpload(api, plan)).resolves.toEqual({ songId: 'song1', key: 'G' });
    expect(api.uploadPdf).toHaveBeenCalledWith('song1', 'G', file);
    expect(api.createSongWithArrangement).toHaveBeenCalledWith({
      songId: 'song1',
      title: 'Sonda-me',
      artistName: 'Aline',
      key: 'G',
      storagePath: 'songs/song1/G-abc.pdf',
      chordCount: 12,
      lyrics: '',
    });
  });

  it('saveUpload passes the plan lyrics for a new song', async () => {
    const api = fakeApi();
    await saveUpload(api, {
      ...base,
      action: 'new-song',
      title: 'Sonda-me',
      artistName: 'Aline',
      lyrics: 'Sonda-me, Senhor',
    });
    expect(api.createSongWithArrangement).toHaveBeenCalledWith(
      expect.objectContaining({ lyrics: 'Sonda-me, Senhor' }),
    );
  });

  it('does not pass lyrics for add-key', async () => {
    const api = fakeApi();
    // Only the new-song branch carries lyrics; a stray field on another plan must be ignored.
    const plan = { ...base, action: 'add-key', songId: 's9', lyrics: 'Sonda-me' } as UploadPlan;
    await saveUpload(api, plan);
    expect(api.addArrangement).toHaveBeenCalledWith('s9', {
      key: 'G',
      storagePath: 'songs/s9/G-abc.pdf',
      chordCount: 12,
    });
    expect(api.createSongWithArrangement).not.toHaveBeenCalled();
  });

  it('saveUpload adds key to existing song', async () => {
    const api = fakeApi();
    await saveUpload(api, { ...base, action: 'add-key', songId: 's9' });
    expect(api.addArrangement).toHaveBeenCalledWith('s9', {
      key: 'G',
      storagePath: 'songs/s9/G-abc.pdf',
      chordCount: 12,
    });
    expect(api.createSongWithArrangement).not.toHaveBeenCalled();
  });

  it('saveUpload replaces generated via callable', async () => {
    const api = fakeApi();
    await saveUpload(api, { ...base, action: 'replace-generated', songId: 's9' });
    expect(api.replaceArrangement).toHaveBeenCalledWith('s9', 'G', 'songs/s9/G-abc.pdf', 12);
  });

  it('deletes uploaded file when saving fails', async () => {
    const boom = new Error('exists');
    const api = fakeApi({ addArrangement: vi.fn(() => Promise.reject(boom)) });
    await expect(saveUpload(api, { ...base, action: 'add-key', songId: 's9' })).rejects.toBe(boom);
    expect(api.deleteFile).toHaveBeenCalledWith('songs/s9/G-abc.pdf');
  });

  it('keeps the original error when cleanup also fails', async () => {
    const boom = new Error('exists');
    const api = fakeApi({
      replaceArrangement: vi.fn(() => Promise.reject(boom)),
      deleteFile: vi.fn(() => Promise.reject(new Error('denied'))),
    });
    await expect(
      saveUpload(api, { ...base, action: 'replace-generated', songId: 's9' }),
    ).rejects.toBe(boom);
  });

  it('throws ArrangementExistsError when another person saved the key first', async () => {
    const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });
    for (const action of ['new-song', 'add-key'] as const) {
      const api = fakeApi({
        createSongWithArrangement: vi.fn(() => Promise.reject(denied)),
        addArrangement: vi.fn(() => Promise.reject(denied)),
        getArrangement: vi.fn(() =>
          Promise.resolve({
            source: 'handmade' as const,
            writer: 'upload' as const,
            storagePath: 'p',
          }),
        ),
      });
      const plan: UploadPlan =
        action === 'new-song'
          ? { ...base, action, title: 'T', artistName: 'A', lyrics: '' }
          : { ...base, action, songId: 's9' };
      await expect(saveUpload(api, plan)).rejects.toBeInstanceOf(ArrangementExistsError);
      expect(api.deleteFile).toHaveBeenCalledTimes(1);
    }
  });

  it('rethrows permission-denied when the arrangement does not exist', async () => {
    const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });
    const api = fakeApi({ addArrangement: vi.fn(() => Promise.reject(denied)) });
    await expect(saveUpload(api, { ...base, action: 'add-key', songId: 's9' })).rejects.toBe(
      denied,
    );
  });

  it('maps callable failed-precondition to ArrangementExistsError', async () => {
    const pre = Object.assign(new Error('handmade'), { code: 'functions/failed-precondition' });
    const api = fakeApi({ replaceArrangement: vi.fn(() => Promise.reject(pre)) });
    await expect(
      saveUpload(api, { ...base, action: 'replace-generated', songId: 's9' }),
    ).rejects.toBeInstanceOf(ArrangementExistsError);
    expect(api.deleteFile).toHaveBeenCalledTimes(1);
  });
});

describe('readArrangement', () => {
  const textDoc = {
    key: 'G',
    source: 'handmade',
    writer: 'text',
    text: 'G   C\nLetra',
    derivedFromKey: null,
    collisions: 0,
  };

  it('lê arranjo de texto sem storagePath', () => {
    expect(readArrangement(textDoc)).toEqual({
      key: 'G',
      source: 'handmade',
      writer: 'text',
      text: 'G   C\nLetra',
      derivedFromKey: null,
      collisions: 0,
    });
  });

  it('descarta texto vazio', () => {
    expect(readArrangement({ ...textDoc, text: '' })).toBeNull();
  });

  it('descarta texto sem campo text string', () => {
    expect(readArrangement({ ...textDoc, text: 42 })).toBeNull();
  });

  it('documento sem writer com storagePath vira upload', () => {
    expect(
      readArrangement({
        key: 'D',
        source: 'handmade',
        storagePath: 'songs/s1/D-abc.pdf',
        derivedFromKey: null,
        collisions: 0,
      }),
    ).toMatchObject({ writer: 'upload', storagePath: 'songs/s1/D-abc.pdf' });
  });

  it('preserva writer overlay de PDF gerado', () => {
    expect(
      readArrangement({
        key: 'A',
        source: 'generated',
        writer: 'overlay',
        storagePath: 'songs/s1/A-abc.pdf',
        derivedFromKey: 'G',
        collisions: 2,
      }),
    ).toMatchObject({ writer: 'overlay', derivedFromKey: 'G', collisions: 2 });
  });

  it('descarta documento sem writer e sem storagePath', () => {
    expect(readArrangement({ key: 'D', source: 'handmade' })).toBeNull();
  });

  it('descarta PDF com storagePath vazio', () => {
    expect(
      readArrangement({ key: 'D', source: 'handmade', writer: 'upload', storagePath: '' }),
    ).toBeNull();
  });

  it('descarta writer desconhecido', () => {
    expect(
      readArrangement({ key: 'D', source: 'handmade', writer: 'foo', storagePath: 'p' }),
    ).toBeNull();
  });

  it('descarta source inválido', () => {
    expect(readArrangement({ key: 'D', source: 'other', writer: 'text', text: 'x' })).toBeNull();
  });
});

describe('getArrangement', () => {
  const api = (): CatalogApi =>
    createCatalogApi({
      app: {} as never,
      auth: {} as never,
      db: {} as never,
      loadStorage: vi.fn(),
      loadFunctions: vi.fn(),
    });

  const snap = (data: Record<string, unknown> | undefined) => ({
    exists: () => data !== undefined,
    data: () => data,
  });

  it('devolve writer text de arranjo de texto, sem storagePath', async () => {
    getDocMock.mockResolvedValueOnce(
      snap({ key: 'G', source: 'handmade', writer: 'text', text: 'G\nLetra' }),
    );
    await expect(api().getArrangement('s1', 'G')).resolves.toMatchObject({
      source: 'handmade',
      writer: 'text',
      text: 'G\nLetra',
    });
  });

  it('devolve writer upload para documento antigo sem writer', async () => {
    getDocMock.mockResolvedValueOnce(
      snap({ key: 'G', source: 'handmade', storagePath: 'songs/s1/G-abc.pdf' }),
    );
    await expect(api().getArrangement('s1', 'G')).resolves.toMatchObject({
      source: 'handmade',
      writer: 'upload',
      storagePath: 'songs/s1/G-abc.pdf',
    });
  });

  it('devolve null quando o tom não existe', async () => {
    getDocMock.mockResolvedValueOnce(snap(undefined));
    await expect(api().getArrangement('s1', 'G')).resolves.toBeNull();
  });

  it('devolve null quando o documento não tem conteúdo válido', async () => {
    getDocMock.mockResolvedValueOnce(snap({ key: 'G', source: 'handmade' }));
    await expect(api().getArrangement('s1', 'G')).resolves.toBeNull();
  });
});
