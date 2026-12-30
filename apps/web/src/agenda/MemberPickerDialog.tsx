import { normalizeText } from '@cifras/chords';
import { useId, useState } from 'react';
import { SearchInput } from '../ui/SearchInput';
import { Dialog } from '../viewer/Dialog';
import type { MemberEntry } from './agendaApi';
import { memberLabel } from './memberLabel';
import type { Role } from './types';

export interface MemberPickerDialogProps {
  role: Role;
  members: readonly MemberEntry[];
  /** Quem está indisponível na data, com o motivo (`null` sem motivo). */
  away: ReadonlyMap<string, string | null>;
  assignedIds: ReadonlySet<string>;
  opener: HTMLElement | null;
  onPick: (memberId: string) => void;
  onClose: () => void;
}

/** Seletor de pessoa para uma função. A indisponibilidade avisa, mas não impede escolher. */
export function MemberPickerDialog({
  role,
  members,
  away,
  assignedIds,
  opener,
  onPick,
  onClose,
}: MemberPickerDialogProps) {
  const titleId = useId();
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const needle = normalizeText(trimmed);
  const found = members.filter((m) => normalizeText(memberLabel(m)).includes(needle));
  const hasRole = (m: MemberEntry) => m.roles.includes(role.id);
  const listed = [...found.filter(hasRole), ...found.filter((m) => !hasRole(m))];

  return (
    <Dialog titleId={titleId} align="top" opener={opener} onClose={onClose}>
      <div className="dialog-head">
        <div className="dialog-head-row">
          <h2 id={titleId} className="dialog-title">
            Escalar em {role.name}
          </h2>
          <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <SearchInput
          aria-label="Buscar pessoa…"
          placeholder="Buscar pessoa…"
          value={query}
          onChange={setQuery}
        />
      </div>
      {listed.length === 0 ? (
        <p className="status">
          {trimmed ? `Nada encontrado para “${trimmed}”.` : 'Nenhum membro ainda.'}
        </p>
      ) : (
        <ul className="list add-song-list">
          {listed.map((member) => {
            const assigned = assignedIds.has(member.uid);
            const reason = away.get(member.uid);
            return (
              <li key={member.uid}>
                <button
                  type="button"
                  className="add-song-option"
                  disabled={assigned}
                  onClick={() => onPick(member.uid)}
                >
                  <span className="escala-nome">{memberLabel(member)}</span>{' '}
                  {hasRole(member) && (
                    <span className="escala-estrela">
                      <span aria-hidden="true">★</span>
                      <span className="sr-only">Tem esta função no perfil</span>
                    </span>
                  )}{' '}
                  {assigned && <span className="pill pill-blue">Já escalado</span>}{' '}
                  {away.has(member.uid) && (
                    <span className="pill pill-amber">Indisponível nessa data</span>
                  )}{' '}
                  {reason && <span className="indisp-reason">{reason}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
