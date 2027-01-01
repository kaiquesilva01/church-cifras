import { useCallback, useEffect, useState } from 'react';
import type { CatalogApi } from '../../catalog/catalogApi';
import type { UploadDecision } from '../decideUpload';
import { lookupUpload } from '../lookupUpload';

export interface LookupInput {
  title: string;
  artist: string;
  key: string;
}

export type LookupState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'error' }
  | { status: 'done'; decision: UploadDecision; songId: string | null };

/**
 * Decisão de gravação para o formulário do Cifra Club (D27). Sem debounce: a primeira leitura
 * já sai no render; `retry` repete a consulta. `input` null = nada a consultar.
 */
export function useCifraClubLookup(api: CatalogApi, input: LookupInput | null) {
  const [recheck, setRecheck] = useState(0);
  const [result, setResult] = useState<{ sig: string; value: LookupState } | null>(null);

  const title = input?.title ?? '';
  const artist = input?.artist ?? '';
  const key = input?.key ?? '';
  const sig = input === null ? null : JSON.stringify([title, artist, key, recheck]);

  useEffect(() => {
    if (sig === null) return;
    let stale = false;
    lookupUpload(api, { title, artist, key }).then(
      (found) => {
        if (!stale) setResult({ sig, value: { status: 'done', ...found } });
      },
      () => {
        if (!stale) setResult({ sig, value: { status: 'error' } });
      },
    );
    return () => {
      stale = true;
    };
  }, [api, sig, title, artist, key]);

  const retry = useCallback(() => setRecheck((n) => n + 1), []);

  const state: LookupState =
    sig === null ? { status: 'idle' } : result?.sig === sig ? result.value : { status: 'checking' };
  return { state, retry };
}
