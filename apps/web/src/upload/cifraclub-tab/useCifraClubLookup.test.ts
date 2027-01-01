import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeCatalogApi, makeSong } from '../../test/fakeCatalogApi';
import { useCifraClubLookup } from './useCifraClubLookup';

const song = makeSong({
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda me',
  artistId: 'aline-barros',
  artistName: 'Aline Barros',
  keys: ['G'],
  handmadeKeys: ['G'],
});
const input = { title: 'Sonda-me', artist: 'Aline Barros', key: 'G' };

describe('useCifraClubLookup', () => {
  it('consulta na primeira leitura, sem debounce', () => {
    const api = fakeCatalogApi([]);
    renderHook(() => useCifraClubLookup(api, input));
    // Sem esperar timer: a consulta já saiu no mesmo ciclo do render (UploadPage espera 300 ms).
    expect(api.findSong).toHaveBeenCalledTimes(1);
  });

  it('devolve a decisão quando a consulta termina', async () => {
    const api = fakeCatalogApi([song], { findSong: vi.fn(() => Promise.resolve(song)) });
    const { result } = renderHook(() => useCifraClubLookup(api, input));
    await waitFor(() => expect(result.current.state.status).toBe('done'));
    expect(result.current.state).toMatchObject({
      status: 'done',
      decision: 'blocked',
      songId: 's1',
    });
  });

  it('erro de API vira estado error; retry repete a consulta', async () => {
    const findSong = vi.fn().mockRejectedValueOnce(new Error('rede')).mockResolvedValue(null);
    const api = fakeCatalogApi([], { findSong });
    const { result } = renderHook(() => useCifraClubLookup(api, input));
    await waitFor(() => expect(result.current.state.status).toBe('error'));
    result.current.retry();
    await waitFor(() =>
      expect(result.current.state).toMatchObject({ status: 'done', decision: 'new-song' }),
    );
    expect(findSong).toHaveBeenCalledTimes(2);
  });

  it('sem entrada (null) fica idle e não consulta', () => {
    const api = fakeCatalogApi([]);
    const { result } = renderHook(() => useCifraClubLookup(api, null));
    expect(result.current.state.status).toBe('idle');
    expect(api.findSong).not.toHaveBeenCalled();
  });
});
