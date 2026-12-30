import { useId, useRef, useState, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { ROLES_PER_MEMBER_MAX } from './roles';
import type { Role } from './types';

export interface MemberRolesSheetProps {
  api: AgendaApi;
  ministryId: string;
  member: MemberEntry;
  roles: Role[];
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onSaved: (roles: string[]) => void;
}

export const LIMIT_MESSAGE = `Limite de ${ROLES_PER_MEMBER_MAX} funções por pessoa. Desmarque uma para marcar outra.`;
export const SAVE_FALLBACK = 'Não foi possível salvar. Tente de novo.';

/** Folha "Funções de {nome}": uma alternância por função. Ids órfãs (função excluída) ficam como linhas. */
export function MemberRolesSheet({
  api,
  ministryId,
  member,
  roles,
  returnTo,
  onClose,
  onSaved,
}: MemberRolesSheetProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(() => new Set(member.roles));
  const [limitError, setLimitError] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });

  const known = roles.map((r) => r.id);
  const orphans = member.roles.filter((id) => !known.includes(id));
  const isEmpty = roles.length === 0 && orphans.length === 0;
  const name = member.displayName ?? member.email ?? 'Pessoa';

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) {
      next.delete(id);
      setLimitError(false);
    } else if (next.size >= ROLES_PER_MEMBER_MAX) {
      setLimitError(true);
      return;
    } else {
      next.add(id);
    }
    setSelected(next);
  }

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function save() {
    if (busy) return;
    const ordered = [
      ...known.filter((id) => selected.has(id)),
      ...orphans.filter((id) => selected.has(id)),
    ];
    setBusy(true);
    setServerError(null);
    try {
      await api.setMemberRoles(ministryId, member.uid, ordered);
      onSaved(ordered);
    } catch {
      setServerError(SAVE_FALLBACK);
    } finally {
      setBusy(false);
    }
  }

  const rows = [
    ...roles.map((r) => ({ id: r.id, label: r.name })),
    ...orphans.map((id) => ({ id, label: 'Função excluída' })),
  ];

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          {`Funções de ${name}`}
        </h2>

        {isEmpty ? (
          <div className="empty-card">
            <strong>Nenhuma função cadastrada</strong>
            <p>Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe.</p>
          </div>
        ) : (
          <ul className="funcao-list">
            {rows.map((row) => {
              const on = selected.has(row.id);
              return (
                <li key={row.id} className="funcao-row">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    className="funcao-switch"
                    disabled={busy}
                    onClick={() => toggle(row.id)}
                  >
                    <span className="funcao-row-name">{row.label}</span>
                    <span className="funcao-switch-track" aria-hidden="true">
                      <span className="funcao-switch-knob" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {limitError && (
          <p role="alert" className="field-error">
            {LIMIT_MESSAGE}
          </p>
        )}
        {serverError && (
          <div role="alert" className="error-box">
            {serverError}
          </div>
        )}

        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          {!isEmpty && (
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
              Salvar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
