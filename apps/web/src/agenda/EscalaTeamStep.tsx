import { useEffect, useId, useRef } from 'react';
import type { MemberEntry } from './agendaApi';
import { assignmentId, type AssignmentPair } from './assignments';
import { memberLabel } from './memberLabel';
import type { Role } from './types';

export interface EscalaTeam {
  roles: Role[];
  members: MemberEntry[];
  /** Quem registrou indisponibilidade na data da escala, com o motivo (`null` sem motivo). */
  away: ReadonlyMap<string, string | null>;
}

export interface EscalaTeamStepProps {
  /** `null` enquanto carrega. */
  team: EscalaTeam | null;
  loadError: boolean;
  onRetry: () => void;
  selected: readonly AssignmentPair[];
  disabled: boolean;
  onAdd: (role: Role, opener: HTMLElement) => void;
  onRemove: (pair: AssignmentPair) => void;
}

/** Passo 2 da Nova escala: quem serve em cada função. */
export function EscalaTeamStep({ team, loadError, onRetry, ...rest }: EscalaTeamStepProps) {
  if (loadError) {
    return (
      <div role="alert" className="error-box">
        <p>Não foi possível carregar a equipe. Tente de novo.</p>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!team) {
    return (
      <div className="escala-funcoes" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="skeleton skeleton-title" aria-hidden="true" />
        ))}
        <span className="sr-only">Carregando…</span>
      </div>
    );
  }
  if (team.roles.length === 0) {
    return (
      <div className="empty-card">
        <p className="empty-card-title">Nenhuma função cadastrada</p>
        <p className="empty-card-text">
          Cadastre as funções em Funções da escala para escolher quem vai servir. Você pode criar a
          escala sem ninguém.
        </p>
      </div>
    );
  }
  return <RoleGroups team={team} {...rest} />;
}

type RoleGroupsProps = Omit<EscalaTeamStepProps, 'team' | 'loadError' | 'onRetry'> & {
  team: EscalaTeam;
};

function RoleGroups({ team, selected, disabled, onAdd, onRemove }: RoleGroupsProps) {
  const base = useId();
  const warningRef = useRef<HTMLParagraphElement>(null);
  const addButtons = useRef(new Map<string, HTMLButtonElement>());

  // Ao carregar a equipe de uma data nova, quem já estava escolhido pode ter ficado indisponível.
  useEffect(() => {
    warningRef.current?.focus();
  }, []);

  const conflicts = team.members.filter(
    (m) =>
      team.away.has(m.uid) &&
      selected.some((p) => p.memberId === m.uid && team.roles.some((r) => r.id === p.roleId)),
  );
  const conflictNames = conflicts
    .map((m) => {
      const reason = team.away.get(m.uid);
      return reason ? `${memberLabel(m)} (${reason})` : memberLabel(m);
    })
    .join(', ');

  return (
    <>
      {conflicts.length > 0 && (
        <p
          ref={warningRef}
          tabIndex={-1}
          role="alert"
          className="escala-aviso"
          onKeyDown={(event) => {
            // O aviso não é parada de Tab: volta à folha, e o useFocusTrap dá a volta dentro dela.
            if (event.key === 'Tab' && event.shiftKey) {
              event.currentTarget.closest<HTMLElement>('[role="dialog"]')?.focus();
            }
          }}
        >
          {conflicts.length === 1
            ? '1 pessoa escalada está indisponível'
            : `${conflicts.length} pessoas escaladas estão indisponíveis`}{' '}
          nessa data: {conflictNames}. Você pode criar a escala mesmo assim.
        </p>
      )}
      <div className="escala-funcoes">
        {team.roles.map((role) => (
          <div
            key={role.id}
            role="group"
            aria-labelledby={`${base}-${role.id}`}
            className="escala-funcao"
          >
            <h3 id={`${base}-${role.id}`} className="escala-funcao-nome">
              {role.name}
            </h3>
            <div className="escala-chips">
              {selected
                .filter((pair) => pair.roleId === role.id)
                .map((pair) => {
                  const member = team.members.find((m) => m.uid === pair.memberId);
                  if (!member) return null;
                  const name = memberLabel(member);
                  const away = team.away.has(member.uid);
                  return (
                    <button
                      key={assignmentId(pair)}
                      type="button"
                      className={away ? 'escala-chip escala-chip--conflito' : 'escala-chip'}
                      aria-label={`Remover ${name} de ${role.name}${away ? ', indisponível nessa data' : ''}`}
                      disabled={disabled}
                      onClick={() => {
                        onRemove(pair);
                        addButtons.current.get(role.id)?.focus();
                      }}
                    >
                      <span className="escala-chip-nome">{name}</span>
                      {away && <span className="escala-chip-marca">Indisponível</span>}
                      <span aria-hidden="true">×</span>
                    </button>
                  );
                })}
              <button
                type="button"
                ref={(el) => {
                  if (el) addButtons.current.set(role.id, el);
                  else addButtons.current.delete(role.id);
                }}
                className="funcao-add"
                aria-label={`Adicionar em ${role.name}`}
                disabled={disabled}
                onClick={(event) => onAdd(role, event.currentTarget)}
              >
                + Adicionar
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
