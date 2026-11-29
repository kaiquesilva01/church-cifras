import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SetlistApi } from './setlistApi';
import type { Setlist } from './types';

export interface SetlistsState {
  status: 'loading' | 'ready' | 'error';
  setlists: Setlist[];
}

const SetlistsContext = createContext<SetlistsState | null>(null);

interface Tagged {
  api: SetlistApi;
  state: SetlistsState;
}

const LOADING: SetlistsState = { status: 'loading', setlists: [] };

/**
 * Uma única assinatura da lista de repertórios compartilhada por todas as telas. O estado guarda a API
 * que o produziu: trocar de API (outro ministério) volta a carregando e lista vazia, sem dado antigo.
 */
export function SetlistsProvider({ api, children }: { api: SetlistApi; children: ReactNode }) {
  const [tagged, setTagged] = useState<Tagged>({ api, state: LOADING });

  useEffect(() => {
    return api.subscribeSetlists(
      (setlists) => setTagged({ api, state: { status: 'ready', setlists } }),
      () =>
        setTagged((prev) => ({
          api,
          // Erro da mesma API mantém a lista; erro de outra API (ministério antigo) não.
          state: {
            status: 'error',
            setlists: prev.api === api ? prev.state.setlists : [],
          },
        })),
    );
  }, [api]);

  const state = tagged.api === api ? tagged.state : LOADING;
  const value = useMemo(() => state, [state]);
  return <SetlistsContext.Provider value={value}>{children}</SetlistsContext.Provider>;
}

export function useSetlistsContext(): SetlistsState {
  const state = useContext(SetlistsContext);
  if (!state) throw new Error('useSetlistsContext precisa estar dentro de SetlistsProvider');
  return state;
}
