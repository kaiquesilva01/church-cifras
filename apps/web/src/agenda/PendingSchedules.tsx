import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { todayLocal } from '../setlists/dates';
import { useAgendaScope } from './AgendaContext';
import type { MyAssignment } from './presence';
import type { Role } from './types';

const PendingSchedulesContext = createContext(0);

/** Quantas escalas, de hoje em diante, esperam a resposta da pessoa. Zero enquanto não se sabe. */
export const usePendingSchedules = (): number => useContext(PendingSchedulesContext);

/** Escalas (não funções) sem resposta. Função excluída não entra: a pessoa não a vê nem responde. */
export function pendingScheduleIds(
  mine: readonly MyAssignment[],
  roles: readonly Pick<Role, 'id'>[],
): string[] {
  const known = new Set(roles.map((role) => role.id));
  return [
    ...new Set(
      mine.filter((a) => a.status === 'pending' && known.has(a.roleId)).map((a) => a.scheduleId),
    ),
  ];
}

/** `1 escala para responder`, `3 escalas para responder`. */
export const pendingLabel = (count: number): string =>
  `${count} ${count === 1 ? 'escala' : 'escalas'} para responder`;

/** O dia de hoje, conferido quando a pessoa volta ao app: ele pode ficar aberto de um dia para o outro. */
function useToday(): string {
  const [today, setToday] = useState(() => todayLocal(new Date()));
  useEffect(() => {
    const check = () => setToday(todayLocal(new Date()));
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  return today;
}

/** Ao vivo: aparece quando um admin escala a pessoa e some quando ela responde. */
export function PendingSchedulesProvider({ children }: { children: ReactNode }) {
  const agenda = useAgendaScope();
  const api = agenda?.api;
  const ministryId = agenda?.ministryId;
  const userId = agenda?.userId;
  const today = useToday();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!api || !ministryId || !userId) return;
    // Escala excluída pode deixar uma atribuição para trás: Minha Escala não a mostra.
    // Sem conexão não dá para saber, e ela conta.
    const countExisting = async (mine: MyAssignment[]) => {
      const ids = pendingScheduleIds(mine, await api.listRoles(ministryId));
      const exists = await Promise.all(
        ids.map((id) =>
          api.getSchedule(ministryId, id).then(
            (schedule) => schedule !== null,
            () => true,
          ),
        ),
      );
      return exists.filter(Boolean).length;
    };
    // Só a leitura mais nova vale: a contagem chega depois da lista.
    let turn = 0;
    const stop = api.watchMyAssignments(
      ministryId,
      userId,
      today,
      (mine) => {
        turn += 1;
        const current = turn;
        if (!mine.some((a) => a.status === 'pending')) {
          setCount(0);
          return;
        }
        countExisting(mine).then(
          (total) => {
            if (current === turn) setCount(total);
          },
          () => undefined,
        );
      },
      // É só um lembrete: sem ele, Minha Escala continua mostrando tudo.
      () => {
        turn += 1;
        setCount(0);
      },
    );
    return () => {
      turn = -1;
      stop();
      setCount(0);
    };
  }, [api, ministryId, userId, today]);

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
