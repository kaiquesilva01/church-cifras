import { useMemo } from 'react';
import { Navigate } from 'react-router';
import { isMinistryAdmin, isRouteWaiting } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { useSetlistsContext } from '../setlists/SetlistsProvider';
import { AgendaPage } from './AgendaPage';
import { createAgendaApi } from './agendaApi';

/** Rota /agenda: qualquer membro (o RequireAccess já garante o acesso ao ministério). */
export function AgendaRoute({ services }: { services: FirebaseServices }) {
  const auth = useAuth();
  const { user, ministry } = auth;
  const repertoire = useSetlistsContext();
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry) {
    // Gate de rota (como RequireRole): com a lista de vínculos ainda carregando, espera e não redireciona.
    if (isRouteWaiting(auth)) {
      return (
        <p role="status" className="status">
          Carregando…
        </p>
      );
    }
    // Sem ministério de vez (ex.: admin da app sem vínculo): não há escala a listar, volta à Início.
    return <Navigate to="/" replace />;
  }
  return (
    <AgendaPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      userId={user?.uid ?? ''}
      isAdmin={isMinistryAdmin(auth)}
      setlists={repertoire.status === 'ready' ? repertoire.setlists : null}
    />
  );
}
