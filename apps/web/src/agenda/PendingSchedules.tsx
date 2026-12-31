import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { todayLocal } from '../setlists/dates';
import { useAgendaScope } from './AgendaContext';
import type { MyAssignment } from './presence';
import type { Role } from './types';

const PendingSchedulesContext = createContext(0);

/** Quantas escalas, de hoje em diante, esperam a resposta da pessoa. Zero enquanto não se sabe. */
export const usePendingSchedules = (): number => useContext(PendingSchedulesContext);

/** Conta escalas, não funções. Função excluída não entra: a pessoa não a vê nem pode responder. */
export function countPendingSchedules(
  mine: readonly MyAssignment[],
  roles: readonly Pick<Role, 'id'>[],
): number {
  const known = new Set(roles.map((role) => role.id));
  return new Set(
    mine.filter((a) => a.status === 'pending' && known.has(a.roleId)).map((a) => a.scheduleId),
  ).size;
}

/** `1 escala para responder`, `3 escalas para responder`. */
export const pendingLabel = (count: number): string =>
  `${count} ${count === 1 ? 'escala' : 'escalas'} para responder`;

/** Ao vivo: aparece quando um admin escala a pessoa e some quando ela responde. */
export function PendingSchedulesProvider({ children }: { children: ReactNode }) {
  const agenda = useAgendaScope();
  const api = agenda?.api;
  const ministryId = agenda?.ministryId;
  const userId = agenda?.userId;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!api || !ministryId || !userId) return;
    // Só a leitura mais nova vale: as funções chegam depois da lista.
    let turn = 0;
    const stop = api.watchMyAssignments(
      ministryId,
      userId,
      todayLocal(new Date()),
      (mine) => {
        turn += 1;
        const current = turn;
        if (!mine.some((a) => a.status === 'pending')) {
          setCount(0);
          return;
        }
        api.listRoles(ministryId).then(
          (roles) => {
            if (current === turn) setCount(countPendingSchedules(mine, roles));
          },
          () => undefined,
        );
      },
      // É só um lembrete: sem ele, Minha Escala continua mostrando tudo.
      () => setCount(0),
    );
    return () => {
      turn = -1;
      stop();
      setCount(0);
    };
  }, [api, ministryId, userId]);

  return (
    <PendingSchedulesContext.Provider value={count}>{children}</PendingSchedulesContext.Provider>
  );
}

/** O número. Quem o usa diz o texto completo ao leitor de tela. */
export function PendingCount({ count, className }: { count: number; className?: string }) {
  return (
    <span className={className ? `pending-count ${className}` : 'pending-count'} aria-hidden="true">
      {count > 9 ? '9+' : count}
    </span>
  );
}
