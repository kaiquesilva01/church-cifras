import { normalizeText } from '@cifras/chords';
import { useId, useRef, useState } from 'react';
import { SearchInput } from '../ui/SearchInput';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { MemberEntry } from './agendaApi';
import type { AssignmentPair } from './assignments';
import { memberLabel } from './memberLabel';
import { PersonAvatar } from './PersonAvatar';
import type { Role } from './types';

export interface MemberPickerDialogProps {
  role: Role;
  roles: readonly Role[];
  members: readonly MemberEntry[];
  /** Quem está indisponível na data, com o motivo (`null` sem motivo). */
  away: ReadonlyMap<string, string | null>;
  /** A equipe até aqui, em todas as funções. */
  assigned: readonly AssignmentPair[];
  opener: HTMLElement | null;
  /** Quem foi escolhido agora, na ordem da lista; nunca vazio. */
  onPick: (memberIds: string[]) => void;
  onClose: () => void;
}

/** Seletor de pessoas para uma função. A indisponibilidade avisa, mas não impede escolher. */
export function MemberPickerDialog({
  role,
  roles,
  members,
  away,
  assigned,
  opener,
  onPick,
  onClose,
}: MemberPickerDialogProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  useFocusTrap(rootRef, { onEscape: onClose, opener });

  const trimmed = query.trim();
  const needle = normalizeText(trimmed);
  const rolesOf = (m: MemberEntry) =>
    roles.filter((r) => m.roles.includes(r.id)).map((r) => r.name);
  const hasRole = (m: MemberEntry) => m.roles.includes(role.id);
  const sorted = [...members.filter(hasRole), ...members.filter((m) => !hasRole(m))];
  const listed = sorted.filter((m) =>
    [memberLabel(m), ...rolesOf(m)].some((text) => normalizeText(text).includes(needle)),
  );

  function toggle(uid: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(uid)) next.add(uid);
      return next;
    });
  }

  return (
    <div
      className="sheet-scrim"
      onClick={(event) => {
        // Com alguém marcado, um toque fora sem querer perderia as escolhas.
        if (event.target === event.currentTarget && picked.size === 0) onClose();
      }}
    >
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet seletor"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <div className="seletor-topo">
          <div>
            <p className="section-eyebrow">Selecionar integrante</p>
            <h2 id={titleId} className="sheet-title">
              Adicionar em {role.name}
            </h2>
          </div>
          <span className="equipe-contagem" role="status">
            <span aria-hidden="true">{picked.size} sel.</span>
            <span className="sr-only">
              {picked.size} {picked.size === 1 ? 'selecionado' : 'selecionados'}
            </span>
          </span>
          <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <SearchInput
          aria-label="Buscar por nome…"
          placeholder="Buscar por nome…"
          value={query}
          onChange={setQuery}
        />
        <div className="seletor-lista">
          {listed.length === 0 ? (
            <p className="status">
              {trimmed ? `Nada encontrado para “${trimmed}”.` : 'Nenhum membro ainda.'}
            </p>
          ) : (
            <ul>
              {listed.map((member) => {
                const name = memberLabel(member);
                const already = assigned.some(
                  (p) => p.memberId === member.uid && p.roleId === role.id,
                );
                const others = roles.filter(
                  (r) =>
                    r.id !== role.id &&
                    assigned.some((p) => p.memberId === member.uid && p.roleId === r.id),
                );
                const isAway = away.has(member.uid);
                const reason = away.get(member.uid);
                const on = picked.has(member.uid);
                return (
                  <li key={member.uid}>
                    <button
                      type="button"
                      className="seletor-pessoa"
                      aria-pressed={on || already}
                      disabled={already}
                      onClick={() => toggle(member.uid)}
                    >
                      {on || already ? (
                        <span
                          className="equipe-avatar equipe-avatar--lg equipe-avatar--marcado"
                          aria-hidden="true"
                        >
                          ✓
                        </span>
                      ) : (
                        <PersonAvatar name={name} />
                      )}{' '}
                      <span className="seletor-texto">
                        <span className="seletor-nome">{name}</span>{' '}
                        <span className="seletor-funcoes">
                          {rolesOf(member).join(' · ') || 'Sem função no perfil'}
                        </span>{' '}
                        {reason && <span className="indisp-reason">{reason}</span>}
                      </span>{' '}
                      <span className="seletor-selos">
                        {already && <span className="pill pill-blue">Já escalado</span>}{' '}
                        {isAway && <span className="pill pill-red">Indisponível</span>}{' '}
                        {others.length > 0 && (
                          <span className="pill pill-amber">
                            Em {others.map((r) => r.name).join(', ')}
                          </span>
                        )}{' '}
                        {!already && !isAway && others.length === 0 && (
                          <span className="pill pill-green">Disponível</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="seletor-rodape">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (picked.size === 0) onClose();
              else onPick(sorted.filter((m) => picked.has(m.uid)).map((m) => m.uid));
            }}
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
