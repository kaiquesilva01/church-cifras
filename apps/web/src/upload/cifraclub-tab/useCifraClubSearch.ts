import { useCallback, useRef, useState } from 'react';
import { normalizeQuery, type CifraClubCandidate, type CifraClubText } from '@cifras/chords';
import type { PageSourceName } from '../../cifraclub/pageSources';
import { canSearch, extractionMessage, isPartial } from './flow';

export interface CifraClubDeps {
  search(query: string): Promise<CifraClubCandidate[]>;
  importPage(url: string): Promise<CifraClubText & { url: string; source: PageSourceName }>;
}

export type ImportedPage = CifraClubText & { url: string; source: PageSourceName };

/** Estados da §4. `results` é a lista pronta; `ready` é a página extraída (formulário, em B5b). */
export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'empty'; query: string }
  | { status: 'error'; query: string; message: string }
  | { status: 'results'; query: string; candidates: CifraClubCandidate[] }
  | {
      status: 'extracting';
      query: string;
      candidates: CifraClubCandidate[];
      picked: CifraClubCandidate;
    }
  | {
      status: 'extract-error';
      query: string;
      candidates: CifraClubCandidate[];
      picked: CifraClubCandidate;
      message: string;
    }
  | {
      status: 'ready';
      query: string;
      candidates: CifraClubCandidate[];
      picked: CifraClubCandidate;
      page: ImportedPage;
      partial: boolean;
    };

export const SEARCH_ERROR_MESSAGE = 'Não foi possível buscar agora.';

/**
 * Máquina de busca e extração do Cifra Club (§4 do plano), sem formulário.
 * Respostas de buscas antigas são descartadas quando uma busca mais nova começa.
 */
export function useCifraClubSearch(deps: CifraClubDeps) {
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const seq = useRef(0);

  const runExtract = useCallback(
    (query: string, candidates: CifraClubCandidate[], picked: CifraClubCandidate) => {
      const id = ++seq.current;
      setState({ status: 'extracting', query, candidates, picked });
      deps
        .importPage(picked.url)
        .then((page) => {
          if (id !== seq.current) return;
          setState({
            status: 'ready',
            query,
            candidates,
            picked,
            page,
            partial: isPartial(page.warnings),
          });
        })
        .catch((err: unknown) => {
          if (id !== seq.current) return;
          setState({
            status: 'extract-error',
            query,
            candidates,
            picked,
            message: extractionMessage(err),
          });
        });
    },
    [deps],
  );

  const search = useCallback(
    (raw: string) => {
      if (!canSearch(raw)) return;
      const query = normalizeQuery(raw);
      const id = ++seq.current;
      setState({ status: 'loading', query });
      deps
        .search(query)
        .then((candidates) => {
          if (id !== seq.current) return;
          setState(
            candidates.length === 0
              ? { status: 'empty', query }
              : { status: 'results', query, candidates },
          );
        })
        .catch(() => {
          if (id !== seq.current) return;
          setState({ status: 'error', query, message: SEARCH_ERROR_MESSAGE });
        });
    },
    [deps],
  );

  const pick = useCallback(
    (candidate: CifraClubCandidate) => {
      const s = state;
      if (s.status !== 'results' && s.status !== 'extract-error') return;
      runExtract(s.query, s.candidates, candidate);
    },
    [state, runExtract],
  );

  const retry = useCallback(() => {
    if (state.status === 'error') search(state.query);
    else if (state.status === 'extract-error')
      runExtract(state.query, state.candidates, state.picked);
  }, [state, search, runExtract]);

  const backToList = useCallback(() => {
    if (
      state.status === 'extract-error' ||
      state.status === 'ready' ||
      state.status === 'extracting'
    ) {
      seq.current++;
      setState({ status: 'results', query: state.query, candidates: state.candidates });
    }
  }, [state]);

  return { state, search, pick, retry, backToList };
}
