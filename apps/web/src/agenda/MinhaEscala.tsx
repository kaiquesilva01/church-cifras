import { useEffect, useState } from 'react';
import type { AgendaApi } from './agendaApi';
import { assignmentId } from './assignments';
import type { MyAssignment, PresenceAnswer } from './presence';
import { PresenceHint, PresenceRow } from './PresenceRow';
import { ScheduleSummary } from './ScheduleList';
import { compareSchedules } from './schedules';
import type { Role, Schedule } from './types';

export interface MinhaEscalaProps {
  api: AgendaApi;
  ministryId: string;
  userId: string;
  /** Hoje em Brasília (YYYY-MM-DD): a lista começa aqui. */
  today: string;
}

interface Loaded {
  schedules: Schedule[];
  roles: Role[];
  mine: MyAssignment[];
}

/** Escalas de hoje em diante em que a pessoa serve, com a resposta de presença por função. */
export function MinhaEscala({ api, ministryId, userId, today }: MinhaEscalaProps) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<Loaded> => {
      const [mine, roles] = await Promise.all([
        api.listMyAssignments(ministryId, userId, today),
        api.listRoles(ministryId, 'server'),
      ]);
      const ids = [...new Set(mine.map((a) => a.scheduleId))];
      const schedules = await Promise.all(ids.map((id) => api.getSchedule(ministryId, id)));
      return { mine, roles, schedules: schedules.filter((s) => s !== null).sort(compareSchedules) };
    };
    load().then(
      (loaded) => {
        if (!active) return;
        setError(false);
        setData(loaded);
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, userId, today, attempt]);

  if (!data) {
    return error ? (
      <div role="alert" className="error-box">
        <p>Não foi possível carregar suas escalas. Tente de novo.</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setError(false);
            setAttempt((n) => n + 1);
          }}
        >
          Tentar de novo
        </button>
      </div>
    ) : (
      <p role="status" className="status">
        Carregando…
      </p>
    );
  }

  // Função ou escala excluída: não há mais onde servir.
  const items = data.schedules
    .map((schedule) => ({
      schedule,
      entries: data.roles.flatMap((role) =>
        data.mine
          .filter((a) => a.scheduleId === schedule.id && a.roleId === role.id)
          .map((entry) => ({ role, entry })),
      ),
    }))
    .filter(({ entries }) => entries.length > 0);

  async function respond(target: MyAssignment, answer: PresenceAnswer) {
    try {
      await api.respondAssignment(ministryId, target.scheduleId, target, answer);
    } catch (problem) {
      // Pode ter respondido em outro aparelho, ou ter saído da escala: mostra o que vale.
      setAttempt((n) => n + 1);
      throw problem;
    }
    setData(
      (prev) =>
        prev && {
          ...prev,
          mine: prev.mine.map((a) =>
            a.scheduleId === target.scheduleId && a.roleId === target.roleId
              ? { ...a, status: answer }
              : a,
          ),
        },
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty-card">
        <p className="empty-card-title">Você não está em nenhuma escala por enquanto.</p>
        <p className="empty-card-text">
          Quando um admin escalar você, ela aparece aqui para você responder.
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="agenda-list">
        {items.map(({ schedule, entries }) => (
          <li key={schedule.id} className="minha-escala-item">
            <div className="agenda-card">
              <ScheduleSummary schedule={schedule} />
            </div>
            {entries.map(({ role, entry }) => (
              <PresenceRow
                key={assignmentId(entry)}
                roleName={role.name}
                scheduleTitle={schedule.title}
                status={entry.status}
                canAnswer
                onAnswer={(answer) => respond(entry, answer)}
              />
            ))}
          </li>
        ))}
      </ul>
      {items.some(({ entries }) => entries.some(({ entry }) => entry.status !== 'pending')) && (
        <PresenceHint />
      )}
    </>
  );
}
