import { useEffect, useState } from 'react';
import type { AgendaScope } from '../agenda/AgendaContext';
import type { Role } from '../agenda/types';

export type MyRoles =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; roles: Role[]; mine: string[] };

/** As funções do ministério e as que a pessoa já tem. Só carrega com `enabled` (membro). */
export function useMyRoles(scope: AgendaScope | null, enabled: boolean) {
  const [state, setState] = useState<MyRoles>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { api, ministryId, userId } = scope ?? {};

  useEffect(() => {
    if (!enabled || !api || !ministryId || !userId) return;
    let active = true;
    Promise.all([api.listRoles(ministryId, 'server'), api.listMembers(ministryId, 'server')]).then(
      ([roles, members]) => {
        if (!active) return;
        const mine = members.find((m) => m.uid === userId)?.roles ?? [];
        setState({ status: 'ready', roles, mine });
      },
      () => {
        if (active) setState({ status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, api, ministryId, userId, attempt]);

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      setAttempt((n) => n + 1);
    },
    saved: (mine: string[]) =>
      setState((prev) => (prev.status === 'ready' ? { ...prev, mine } : prev)),
  };
}
