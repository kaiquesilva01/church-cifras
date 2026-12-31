import { createContext, useContext } from 'react';
import type { AgendaApi } from './agendaApi';

export interface AgendaScope {
  api: AgendaApi;
  ministryId: string;
  userId: string;
  isAdmin: boolean;
}

/** Escala do ministério atual para telas de fora da agenda. `null` sem ministério: quem usa some com o campo. */
export const AgendaContext = createContext<AgendaScope | null>(null);

export const useAgendaScope = (): AgendaScope | null => useContext(AgendaContext);
