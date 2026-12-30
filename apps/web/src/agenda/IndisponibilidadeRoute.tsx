import { useMemo } from 'react';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { createAgendaApi } from './agendaApi';
import { IndisponibilidadePage } from './IndisponibilidadePage';

/** Rota /agenda/indisponibilidade: qualquer membro (o RequireAccess já garante o acesso ao ministério). */
export function IndisponibilidadeRoute({ services }: { services: FirebaseServices }) {
  const auth = useAuth();
  const { user, ministry } = auth;
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry || !user) return null;
  return (
    <IndisponibilidadePage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      memberId={user.uid}
      memberName={user.displayName ?? user.email ?? 'Você'}
      isAdmin={isMinistryAdmin(auth)}
      backTo="/agenda"
    />
  );
}
