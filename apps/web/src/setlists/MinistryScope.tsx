import { useMemo, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { AgendaContext, type AgendaScope } from '../agenda/AgendaContext';
import { createAgendaApi } from '../agenda/agendaApi';
import { PendingSchedulesProvider } from '../agenda/PendingSchedules';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { ActiveSetlistProvider } from './ActiveSetlistProvider';
import { createNullSetlistApi } from './nullSetlistApi';
import { createSetlistApi, type SetlistApi } from './setlistApi';
import { SetlistApiProvider } from './SetlistApiContext';
import { SetlistsProvider } from './SetlistsProvider';

/**
 * Layout de repertórios: o provedor existe sempre e nunca some com a rota. Sem acesso liberado ou
 * sem ministério carregado, a API é a nula (lista vazia, escrita recusada).
 */
export function MinistryScope({
  services,
  children,
}: {
  services: FirebaseServices;
  children: ReactNode;
}) {
  const auth = useAuth();
  const ministryId = auth.access === 'granted' ? auth.ministry?.id : undefined;
  const api = useMemo<SetlistApi>(
    () => (ministryId ? createSetlistApi(services, { ministryId }) : createNullSetlistApi()),
    [services, ministryId],
  );
  const userId = auth.user?.uid;
  const isAdmin = isMinistryAdmin(auth);
  const agenda = useMemo<AgendaScope | null>(
    () =>
      ministryId && userId ? { api: createAgendaApi(services), ministryId, userId, isAdmin } : null,
    [services, ministryId, userId, isAdmin],
  );
  return (
    <AgendaContext.Provider value={agenda}>
      <SetlistApiProvider api={api}>
        <SetlistsProvider api={api}>
          <ActiveSetlistProvider api={api}>
            <PendingSchedulesProvider>{children}</PendingSchedulesProvider>
          </ActiveSetlistProvider>
        </SetlistsProvider>
      </SetlistApiProvider>
    </AgendaContext.Provider>
  );
}

/** Subárvore de /repertorios/:id: só ela remonta quando o ministério muda. */
export function RepertoryScope({ children }: { children: ReactNode }) {
  const { ministry } = useAuth();
  if (!ministry) return <Navigate to="/" replace />;
  return <div key={ministry.id}>{children}</div>;
}
