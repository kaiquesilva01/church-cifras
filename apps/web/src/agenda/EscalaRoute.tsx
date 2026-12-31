import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router';
import { isMinistryAdmin, isRouteWaiting } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { useSetlistsContext } from '../setlists/SetlistsProvider';
import { createAgendaApi } from './agendaApi';
import { EscalaPage } from './EscalaPage';

/** Rota /agenda/:id: qualquer membro do ministério vê; as ações são do admin. */
export function EscalaRoute({ services }: { services: FirebaseServices }) {
  const auth = useAuth();
  const { user, ministry } = auth;
  const repertoire = useSetlistsContext();
  const { id } = useParams();
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry || !user || !id) {
    // Mesmo gate de /agenda: espera os vínculos antes de desistir.
    if (isRouteWaiting(auth)) {
      return (
        <p role="status" className="status">
          Carregando…
        </p>
      );
    }
    return <Navigate to="/" replace />;
  }
  return (
    <EscalaPage
      key={`${ministry.id}/${id}`}
      api={api}
      ministryId={ministry.id}
      scheduleId={id}
      userId={user.uid}
      isAdmin={isMinistryAdmin(auth)}
      repertoire={repertoire}
    />
  );
}
