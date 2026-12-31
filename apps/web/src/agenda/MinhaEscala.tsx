import { useEffect, useState } from 'react';
import { todayLocal } from '../setlists/dates';
import type { AgendaApi } from './agendaApi';
import { assignmentId } from './assignments';
import { refusedText, type MyAssignment, type PresenceAnswer } from './presence';
import { PresenceHint, PresenceRow, RefusedNotice } from './PresenceRow';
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

async function loadMine(
  api: AgendaApi,
  ministryId: string,
  userId: string,
  today: string,
): Promise<Loaded> {
  const [mine, roles] = await Promise.all([
    api.listMyAssignments(ministryId, userId, today),
    api.listRoles(ministryId, 'server'),
  ]);
  const ids = [...new Set(mine.map((a) => a.scheduleId))];
  const schedules = await Promise.all(ids.map((id) => api.getSchedule(ministryId, id)));
  return { mine, roles, schedules: schedules.filter((s) => s !== null).sort(compareSchedules) };
}

/** Função ou escala excluída não entra: não há mais onde servir. */
const itemsOf = ({ schedules, roles, mine }: Loaded) =>
  schedules
    .map((schedule) => ({
      schedule,
      entries: roles.flatMap((role) =>
        mine
          .filter((a) => a.scheduleId === schedule.id && a.roleId === role.id)
          .map((entry) => ({ role, entry })),
      ),
    }))
    .filter(({ entries }) => entries.length > 0);

/** Escalas de hoje em diante em que a pessoa serve, com a resposta de presença por função. */
export function MinhaEscala({ api, ministryId, userId, today }: MinhaEscalaProps) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadMine(api, ministryId, userId, today).then(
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

  const items = itemsOf(data);

  async function respond(target: MyAssignment, where: string, answer: PresenceAnswer) {
    setRefused(null);
    try {
      await api.respondAssignment(ministryId, target.scheduleId, target, answer);
    } catch (problem) {
      // Pode ter respondido em outro aparelho, ou ter saído da escala: mostra o que vale e diz.
      const fresh = await loadMine(api, ministryId, userId, today);
      setData(fresh);
      const now = itemsOf(fresh)
        .flatMap(({ entries }) => entries.map(({ entry }) => entry))
        .find((e) => e.scheduleId === target.scheduleId && e.roleId === target.roleId)?.status;
      if (now === 'pending') throw problem;
      if (now !== answer) setRefused(refusedText(where, now));
      return;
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
      <>
        {refused && <RefusedNotice text={refused} />}
        <div className="empty-card">
          <p className="empty-card-title">Você não está em nenhuma escala por enquanto.</p>
          <p className="empty-card-text">
            Quando um admin escalar você, ela aparece aqui para você responder.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      {refused && <RefusedNotice text={refused} />}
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
                schedule={schedule}
                status={entry.status}
                // `today` é de quando a tela abriu; o dia pode ter virado.
                canAnswer={schedule.date >= todayLocal(new Date())}
                onAnswer={(answer) => respond(entry, `${role.name}, ${schedule.title}`, answer)}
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
