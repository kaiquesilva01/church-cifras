import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { MemberEntry } from './agendaApi';
import { assignmentId, type AssignmentPair } from './assignments';
import { PlusIcon, RoleTile } from './icons';
import { memberLabel } from './memberLabel';
import { PersonAvatar } from './PersonAvatar';
import { rolesBySection, sectionOf } from './roleLook';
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
  /** Entre o aviso de conflito, que fica sempre no topo, e as funções. */
  children?: ReactNode;
}

/** Passo 2 da Nova escala: quem serve em cada função. */
export function EscalaTeamStep({
  team,
  loadError,
  onRetry,
  children,
  ...rest
}: EscalaTeamStepProps) {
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
      <>
        {children}
        <div className="empty-card">
          <p className="empty-card-title">Nenhuma função cadastrada</p>
          <p className="empty-card-text">
            Toque em + Nova função para escolher quem vai servir. Você pode criar a escala sem
            ninguém.
          </p>
        </div>
      </>
    );
  }
  return (
    <RoleGroups team={team} {...rest}>
      {children}
    </RoleGroups>
  );
}

type RoleGroupsProps = Omit<EscalaTeamStepProps, 'team' | 'loadError' | 'onRetry'> & {
  team: EscalaTeam;
};

function RoleGroups({ team, selected, disabled, onAdd, onRemove, children }: RoleGroupsProps) {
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
      {children}
      <div className="equipe-secoes">
        {rolesBySection(team.roles).map(({ section, label, roles }) => (
          <section key={section} aria-labelledby={`${base}-${section}`}>
            <div className="equipe-secao-topo">
              <h3 id={`${base}-${section}`} className="section-eyebrow">
                {label}
              </h3>
              <span className="equipe-secao-total">
                <span className="sr-only">Funções com gente: </span>
                {roles.filter((role) => peopleIn(role).length > 0).length}/{roles.length}
              </span>
            </div>
            <div className="equipe-funcoes">{roles.map(roleCard)}</div>
          </section>
        ))}
      </div>
    </>
  );

  function peopleIn(role: Role) {
    return selected.flatMap((pair) => {
      const member =
        pair.roleId === role.id ? team.members.find((m) => m.uid === pair.memberId) : undefined;
      return member ? [{ pair, member }] : [];
    });
  }

  function roleCard(role: Role) {
    const people = peopleIn(role);
    const empty = people.length === 0;
    return (
      <div
        key={role.id}
        role="group"
        aria-labelledby={`${base}-${role.id}`}
        className="equipe-funcao"
      >
        <div className="equipe-funcao-topo">
          <RoleTile role={role} />
          <h4 id={`${base}-${role.id}`} className="equipe-funcao-nome">
            {role.name}
          </h4>
          {!empty && <span className="equipe-funcao-total">{people.length}</span>}
          <button
            type="button"
            ref={(el) => {
              if (el) addButtons.current.set(role.id, el);
              else addButtons.current.delete(role.id);
            }}
            // Vazia, o cartão inteiro é o botão; com gente, só o + redondo.
            className={empty ? 'equipe-add equipe-add--cartao' : 'equipe-add equipe-add--mais'}
            aria-label={`Adicionar em ${role.name}`}
            disabled={disabled}
            onClick={(event) => onAdd(role, event.currentTarget)}
          >
            {empty ? '+ Adicionar' : <PlusIcon />}
          </button>
        </div>
        {!empty && (
          <div className="escala-chips">
            {people.map(({ pair, member }) => {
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
                  <PersonAvatar name={name} tone={sectionOf(role)} size="sm" />
                  <span className="escala-chip-nome">{name}</span>
                  {away && <span className="escala-chip-marca">Indisponível</span>}
                  <span aria-hidden="true">×</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }
}
