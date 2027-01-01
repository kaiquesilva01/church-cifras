import { describe, expect, it, vi } from 'vitest';
import { ArrangementExistsError } from '../../catalog/catalogApi';
import { fakeCatalogApi, makeSong } from '../../test/fakeCatalogApi';
import { saveCifraClubText } from './save';

const TEXT = 'Tom: G\n\nG  C\nSonda-me, Senhor';
const input = { title: ' Sonda-me ', artist: ' Aline Barros ', keyName: 'G', text: TEXT };
const existing = makeSong({
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda me',
  artistId: 'aline-barros',
  artistName: 'Aline Barros',
  keys: ['G'],
  handmadeKeys: [],
});

describe('saveCifraClubText', () => {
  it('música nova: cria com o id reservado e o texto preparado', async () => {
    const api = fakeCatalogApi([]);
    const out = await saveCifraClubText(api, input);
    expect(out).toEqual({ status: 'saved', songId: 'new-id', key: 'G' });
    expect(api.createSongWithTextArrangement).toHaveBeenCalledWith({
      songId: 'new-id',
      title: 'Sonda-me',
      artistName: 'Aline Barros',
      key: 'G',
      text: TEXT,
      chordCount: 2,
      lyrics: 'Sonda-me, Senhor',
    });
  });

  it('o cabeçalho "Tom:" não conta como acorde nem entra na letra', async () => {
    const api = fakeCatalogApi([]);
    await saveCifraClubText(api, { ...input, text: 'Tom: G\n\nG\nLetra' });
    expect(api.createSongWithTextArrangement).toHaveBeenCalledWith(
      expect.objectContaining({ chordCount: 1, lyrics: 'Letra' }),
    );
  });

  it('"Capotraste:" não entra na letra', async () => {
    const api = fakeCatalogApi([]);
    await saveCifraClubText(api, {
      ...input,
      text: 'Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\nG  C\nLetra',
    });
    expect(api.createSongWithTextArrangement).toHaveBeenCalledWith(
      expect.objectContaining({
        chordCount: 2,
        lyrics: expect.not.stringContaining('Capotraste'),
      }),
    );
  });

  it('tom novo em música existente: addTextArrangement', async () => {
    const api = fakeCatalogApi([existing], {
      findSong: vi.fn(() => Promise.resolve(existing)),
      getArrangement: vi.fn(() => Promise.resolve(null)),
    });
    expect(await saveCifraClubText(api, input)).toEqual({
      status: 'saved',
      songId: 's1',
      key: 'G',
    });
    expect(api.addTextArrangement).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ key: 'G', text: TEXT, chordCount: 2 }),
    );
    expect(api.createSongWithTextArrangement).not.toHaveBeenCalled();
  });

  it('tom gerado pelo sistema: replaceTextArrangement, sem letra', async () => {
    const api = fakeCatalogApi([existing], {
      findSong: vi.fn(() => Promise.resolve(existing)),
      getArrangement: vi.fn(() =>
        Promise.resolve({
          source: 'generated' as const,
          writer: 'overlay' as const,
          storagePath: 'songs/s1/G.pdf',
        }),
      ),
    });
    expect(await saveCifraClubText(api, input)).toEqual({
      status: 'saved',
      songId: 's1',
      key: 'G',
    });
    expect(api.replaceTextArrangement).toHaveBeenCalledWith('s1', {
      key: 'G',
      text: TEXT,
      chordCount: 2,
    });
  });

  it('tom feito à mão: blocked, sem gravar nada', async () => {
    const api = fakeCatalogApi([existing], {
      findSong: vi.fn(() => Promise.resolve(existing)),
    });
    expect(await saveCifraClubText(api, input)).toEqual({ status: 'blocked' });
    expect(api.createSongWithTextArrangement).not.toHaveBeenCalled();
    expect(api.addTextArrangement).not.toHaveBeenCalled();
    expect(api.replaceTextArrangement).not.toHaveBeenCalled();
  });

  it('texto longo demais: invalid com a mensagem de D26, sem consultar nada', async () => {
    const api = fakeCatalogApi([]);
    const out = await saveCifraClubText(api, { ...input, text: 'G ' + 'x'.repeat(20_000) });
    expect(out).toEqual({
      status: 'invalid',
      message: 'O texto importado passou de 20.000 caracteres; edite antes de salvar.',
    });
    expect(api.findSong).not.toHaveBeenCalled();
  });

  it('sem acordes: invalid com a mensagem de D26', async () => {
    const api = fakeCatalogApi([]);
    const out = await saveCifraClubText(api, { ...input, text: 'Só letra aqui' });
    expect(out).toEqual({
      status: 'invalid',
      message: 'Não há cifra com acordes nessa página.',
    });
  });

  it('ArrangementExistsError na gravação vira conflito', async () => {
    const api = fakeCatalogApi([], {
      createSongWithTextArrangement: vi.fn(() => Promise.reject(new ArrangementExistsError())),
    });
    expect(await saveCifraClubText(api, input)).toEqual({ status: 'conflict' });
  });

  it('add-key negado com tom já existente vira conflito', async () => {
    const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });
    const api = fakeCatalogApi([existing], {
      findSong: vi.fn(() => Promise.resolve(existing)),
      getArrangement: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ source: 'handmade', writer: 'upload', storagePath: 'x' }),
      addTextArrangement: vi.fn(() => Promise.reject(denied)),
    });
    expect(await saveCifraClubText(api, input)).toEqual({ status: 'conflict' });
  });

  it('replace-generated com failed-precondition vira conflito', async () => {
    const pre = Object.assign(new Error('pre'), { code: 'functions/failed-precondition' });
    const api = fakeCatalogApi([existing], {
      findSong: vi.fn(() => Promise.resolve(existing)),
      getArrangement: vi.fn(() =>
        Promise.resolve({
          source: 'generated' as const,
          writer: 'overlay' as const,
          storagePath: 'songs/s1/G.pdf',
        }),
      ),
      replaceTextArrangement: vi.fn(() => Promise.reject(pre)),
    });
    expect(await saveCifraClubText(api, input)).toEqual({ status: 'conflict' });
  });

  it('outro erro vira falha', async () => {
    const api = fakeCatalogApi([], {
      createSongWithTextArrangement: vi.fn(() => Promise.reject(new Error('rede'))),
    });
    expect(await saveCifraClubText(api, input)).toEqual({ status: 'failed' });
  });
});
