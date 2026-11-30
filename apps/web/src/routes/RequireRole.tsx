import { Navigate, Outlet } from 'react-router';
import {
  canListSetlists,
  canUpload,
  isAppAdmin,
  isMinistryAdmin,
  isRouteWaiting,
} from '../auth/permissions';
import { type AuthState, useAuth } from '../auth/useAuth';
import { SetlistNotFound } from '../setlists/SetlistNotFound';
import { MinistryLoadError } from './MinistryLoadError';

/** Predicado de rota: cada um vem de `auth/permissions.ts`. */
export type RoutePermission = 'upload' | 'appAdmin' | 'ministryAdmin' | 'listSetlists';

const PERMISSIONS: Record<RoutePermission, (auth: AuthState) => boolean> = {
  upload: canUpload,
  appAdmin: isAppAdmin,
  ministryAdmin: isMinistryAdmin,
  listSetlists: canListSetlists,
};

/** Predicados que leem o ministério: esperam a carga e mostram o erro dela. Os de claim, não. */
const NEEDS_MINISTRY: Record<RoutePermission, boolean> = {
  upload: false,
  appAdmin: false,
  ministryAdmin: true,
  listSetlists: true,
};

export function RequireRole({
  when,
  deniedAs = 'home',
}: {
  when: RoutePermission;
  /** Quando negado: volta para Início (padrão) ou mostra "Repertório não encontrado" (rota de um repertório). */
  deniedAs?: 'home' | 'notFound';
}) {
  const auth = useAuth();
  if (NEEDS_MINISTRY[when]) {
    // Vínculos ou documento do ministério ainda carregando: espera, sem redirecionar.
    if (isRouteWaiting(auth)) {
      return (
        <p role="status" className="status">
          Carregando…
        </p>
      );
    }
    // Leitura dos vínculos falhou (inclusive para o admin da app): erro com retry, sem redirecionar.
    if (auth.membershipsFailed) {
      return <MinistryLoadError missing={false} />;
    }
    // Falha ao carregar o documento do ministério: erro com retry, sem redirecionar.
    if (auth.access === 'granted' && auth.ministryFailed) {
      return <MinistryLoadError missing={auth.ministryMissing} />;
    }
  }
  // Claims (upload, appAdmin) decidem na hora, mesmo com o documento do ministério pendente ou falho.
  if (PERMISSIONS[when](auth)) return <Outlet />;
  return deniedAs === 'notFound' ? <SetlistNotFound /> : <Navigate to="/" replace />;
}
