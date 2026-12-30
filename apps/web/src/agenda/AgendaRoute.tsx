import { useMemo } from 'react';
import { Navigate } from 'react-router';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { AgendaPage } from './AgendaPage';
import { createAgendaApi } from './agendaApi';

/** Rota /agenda: qualquer membro (o RequireAccess já garante o acesso ao ministério). */
export function AgendaRoute({ services }: { services: FirebaseServices }) {
  const auth = useAuth();
  const { user, ministry } = auth;
  const api = useMemo(() => createAgendaApi(services), [services]);
  // Sem ministério (ex.: admin da app sem vínculo) não há escala a listar: volta à Início, como as outras rotas.
  if (!ministry) return <Navigate to="/" replace />;
  return (
    <AgendaPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      createdBy={user?.uid ?? ''}
      isAdmin={isMinistryAdmin(auth)}
    />
  );
}
