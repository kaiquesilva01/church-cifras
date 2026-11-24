import { createContext, useContext, type ReactNode } from 'react';
import type { SetlistApi } from './setlistApi';

const SetlistApiContext = createContext<SetlistApi | null>(null);

/** Expõe a API de repertórios do ministério atual (ou a nula) para as telas. */
export function SetlistApiProvider({ api, children }: { api: SetlistApi; children: ReactNode }) {
  return <SetlistApiContext.Provider value={api}>{children}</SetlistApiContext.Provider>;
}

export function useSetlistApi(): SetlistApi {
  const api = useContext(SetlistApiContext);
  if (!api) throw new Error('useSetlistApi precisa estar dentro de MinistryScope');
  return api;
}
