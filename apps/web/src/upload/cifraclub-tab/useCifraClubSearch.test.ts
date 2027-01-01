import { act, renderHook, waitFor } from '@testing-library/react';
import { CifraClubError, type CifraClubText, type CifraClubCandidate } from '@cifras/chords';
import { describe, expect, it, vi } from 'vitest';
import { useCifraClubSearch, type CifraClubDeps } from './useCifraClubSearch';

const cand = (title: string): CifraClubCandidate => ({
  title,
  artist: 'Aline Barros',
  url: `https://www.cifraclub.com.br/aline-barros/${title.toLowerCase()}/`,
});

const page = (warnings: CifraClubText['warnings'] = []) => ({
  text: 'Tom: G\n\nLetra',
  tone: 'G',
  key: null,
  capo: null,
  lines: [],
  warnings,
  url: 'https://www.cifraclub.com.br/aline-barros/sonda-me/',
  source: 'jina' as const,
});

function deps(over: Partial<CifraClubDeps> = {}): CifraClubDeps {
  return {
    search: vi.fn(() => Promise.resolve([cand('Sonda-me')])),
    importPage: vi.fn(() => Promise.resolve(page())),
    ...over,
  };
}

describe('useCifraClubSearch', () => {
  it('começa em idle', () => {
    const { result } = renderHook(() => useCifraClubSearch(deps()));
    expect(result.current.state).toEqual({ status: 'idle' });
  });

  it('idle → loading → results com a lista', async () => {
    const d = deps();
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('  Sonda-me '));
    expect(result.current.state).toMatchObject({ status: 'loading', query: 'Sonda-me' });
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    expect(d.search).toHaveBeenCalledWith('Sonda-me');
    expect(result.current.state).toMatchObject({ candidates: [cand('Sonda-me')] });
  });

  it('busca sem resultado vai para empty', async () => {
    const d = deps({ search: vi.fn(() => Promise.resolve([])) });
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('zzzz'));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'empty', query: 'zzzz' }));
  });

  it('erro de busca vai para error e Tentar de novo repete a última busca', async () => {
    const search = vi
      .fn<CifraClubDeps['search']>()
      .mockRejectedValueOnce(new CifraClubError('unavailable'))
      .mockResolvedValueOnce([cand('Sonda-me')]);
    const { result } = renderHook(() => useCifraClubSearch(deps({ search })));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('error'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    expect(search).toHaveBeenLastCalledWith('sonda');
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('busca fora da régua não chama a API', () => {
    const d = deps();
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('a'));
    expect(result.current.state).toEqual({ status: 'idle' });
    expect(d.search).not.toHaveBeenCalled();
  });

  it('clique em candidato: extracting → ready', async () => {
    const d = deps();
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    expect(result.current.state).toMatchObject({
      status: 'extracting',
      picked: cand('Sonda-me'),
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(d.importPage).toHaveBeenCalledWith(cand('Sonda-me').url);
    expect(result.current.state).toMatchObject({ partial: false, page: { tone: 'G' } });
  });

  it('erro de extração vai para extract-error com a mensagem de D26', async () => {
    const d = deps({
      importPage: vi.fn(() => Promise.reject(new CifraClubError('unavailable'))),
    });
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('extract-error'));
    expect(result.current.state).toMatchObject({
      message: 'Não foi possível buscar a cifra agora.',
    });
  });

  it('Tentar de novo na extração repete a mesma página; Voltar à lista mantém busca e lista', async () => {
    const importPage = vi
      .fn<CifraClubDeps['importPage']>()
      .mockRejectedValueOnce(new CifraClubError('unavailable'))
      .mockRejectedValueOnce(new CifraClubError('unavailable'))
      .mockResolvedValueOnce(page());
    const { result } = renderHook(() => useCifraClubSearch(deps({ importPage })));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('extract-error'));

    act(() => result.current.backToList());
    expect(result.current.state).toMatchObject({
      status: 'results',
      query: 'sonda',
      candidates: [cand('Sonda-me')],
    });

    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('extract-error'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(importPage).toHaveBeenCalledTimes(3);
  });

  it('warnings diferentes de missing-body seguem para ready com partial', async () => {
    const d = deps({
      importPage: vi.fn(() => Promise.resolve(page(['missing-tone']))),
    });
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(result.current.state).toMatchObject({ partial: true });
  });

  it('só missing-body não marca partial', async () => {
    const d = deps({
      importPage: vi.fn(() => Promise.resolve(page(['missing-body']))),
    });
    const { result } = renderHook(() => useCifraClubSearch(d));
    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(result.current.state).toMatchObject({ partial: false });
  });

  it('resposta tardia de uma busca antiga não sobrescreve a busca mais nova', async () => {
    let resolveFirst!: (candidates: CifraClubCandidate[]) => void;
    const search = vi
      .fn<CifraClubDeps['search']>()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce([cand('Ressuscita-me')]);
    const { result } = renderHook(() => useCifraClubSearch(deps({ search })));

    act(() => result.current.search('sonda'));
    act(() => result.current.search('ressuscita'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    expect(result.current.state).toMatchObject({
      query: 'ressuscita',
      candidates: [cand('Ressuscita-me')],
    });

    act(() => resolveFirst([cand('Sonda-me')]));
    await Promise.resolve();
    expect(result.current.state).toMatchObject({
      query: 'ressuscita',
      candidates: [cand('Ressuscita-me')],
    });
  });

  it('resposta tardia de uma extração antiga não sobrescreve a extração mais nova', async () => {
    let resolveFirst!: (page: CifraClubText & { url: string; source: 'jina' }) => void;
    const importPage = vi
      .fn<CifraClubDeps['importPage']>()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce(page(['missing-tone']));
    const { result } = renderHook(() => useCifraClubSearch(deps({ importPage })));

    act(() => result.current.search('sonda'));
    await waitFor(() => expect(result.current.state.status).toBe('results'));
    act(() => result.current.pick(cand('Sonda-me')));
    act(() => result.current.backToList());
    act(() => result.current.pick(cand('Sonda-me')));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(result.current.state).toMatchObject({ partial: true });

    act(() => resolveFirst(page()));
    await Promise.resolve();
    expect(result.current.state).toMatchObject({ status: 'ready', partial: true });
  });
});
