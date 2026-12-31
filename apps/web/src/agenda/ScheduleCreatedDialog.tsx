import { useId } from 'react';
import { Dialog } from '../viewer/Dialog';
import type { AssignmentPair } from './assignments';
import type { EscalaTeam } from './EscalaTeamStep';
import { CheckIcon } from './icons';
import { memberLabel } from './memberLabel';
import { OccurrenceList } from './OccurrenceList';
import type { Occurrence } from './replication';
import { rolesBySection } from './roleLook';
import { shortDate } from './scheduleDate';

export interface CreatedSchedule {
  id: string;
  title: string;
  date: string;
  time: string;
  pairs: readonly AssignmentPair[];
  /** As outras datas do mês, quando replicou. */
  occurrences: readonly Occurrence[];
}

export interface ScheduleCreatedDialogProps {
  created: CreatedSchedule;
  team: EscalaTeam;
  opener: HTMLElement | null;
  onClose: () => void;
  onOpen: () => void;
}

/** Confirmação da escala criada, com o resumo de quem vai servir. */
export function ScheduleCreatedDialog({
  created,
  team,
  opener,
  onClose,
  onOpen,
}: ScheduleCreatedDialogProps) {
  const titleId = useId();
  const lines = rolesBySection(team.roles)
    .flatMap(({ roles }) => roles)
    .map((role) => ({
      role,
      names: created.pairs
        .filter((p) => p.roleId === role.id)
        .flatMap((p) => team.members.filter((m) => m.uid === p.memberId).map(memberLabel)),
    }))
    .filter(({ names }) => names.length > 0);
  return (
    <Dialog titleId={titleId} opener={opener} onClose={onClose}>
      <span className="escala-criada-icone">
        <CheckIcon />
      </span>
      <h2 id={titleId} className="dialog-title">
        {created.occurrences.length > 0
          ? `${1 + created.occurrences.length} escalas criadas!`
          : 'Escala criada!'}
      </h2>
      <p className="escala-texto-apoio">
        {created.title} · {shortDate(created.date)} · {created.time}
        {team.roles.length > 0 && ` · ${lines.length}/${team.roles.length} funções`}
      </p>
      <div className="escala-texto">
        {lines.length === 0 ? (
          <p>Nenhum integrante escalado ainda. Você pode adicionar a equipe depois.</p>
        ) : (
          <ul>
            {lines.map(({ role, names }) => (
              <li key={role.id}>
                <strong>{role.name}:</strong> {names.join(', ')}
              </li>
            ))}
          </ul>
        )}
        {created.occurrences.length > 0 && (
          <div className="replica-criadas">
            <p>
              <strong>Também criada em:</strong>
            </p>
            <OccurrenceList occurrences={created.occurrences} members={team.members} />
          </div>
        )}
      </div>
      <div className="dialog-actions escala-texto-acoes">
        <button type="button" className="btn" onClick={onClose}>
          Fechar
        </button>
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          Continuar editando
        </button>
      </div>
    </Dialog>
  );
}
