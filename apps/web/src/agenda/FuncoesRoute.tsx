import { useMemo } from 'react';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { createAgendaApi } from './agendaApi';
import { FuncoesPage } from './FuncoesPage';

/** Rota /agenda/funcoes: o RequireRole já exige admin do ministério. */
export function FuncoesRoute({ services }: { services: FirebaseServices }) {
  const { user, ministry } = useAuth();
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry) return null;
  return (
    <FuncoesPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      createdBy={user?.uid ?? ''}
      backTo="/agenda"
    />
  );
}
