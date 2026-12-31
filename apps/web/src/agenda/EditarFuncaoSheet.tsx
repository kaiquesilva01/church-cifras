import { useId, useRef, useState, type FormEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi, RoleLook } from './agendaApi';
import { iconOf, sectionOf } from './roleLook';
import { RoleLookFields } from './RoleLookFields';
import type { Role } from './types';

export interface EditarFuncaoSheetProps {
  api: AgendaApi;
  ministryId: string;
  role: Role;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onSaved: (look: RoleLook) => void;
}

/** Seção e ícone de uma função que já existe. O nome não muda: ele é o id. */
export function EditarFuncaoSheet({
  api,
  ministryId,
  role,
  returnTo,
  onClose,
  onSaved,
}: EditarFuncaoSheetProps) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [look, setLook] = useState<RoleLook>({ section: sectionOf(role), icon: iconOf(role) });
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await api.updateRoleLook(ministryId, role.id, look);
      onSaved(look);
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <div
      className="sheet-scrim"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        {/* O Fechar vem antes dos rádios: o useFocusTrap precisa de um primeiro item que o Tab alcança. */}
        <div className="passo-titulo">
          <h2 id={titleId} className="sheet-title">
            {role.name}
          </h2>
          <button
            type="button"
            className="dialog-close"
            aria-label="Fechar"
            onClick={onClose}
            disabled={busy}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)}>
          <RoleLookFields value={look} disabled={busy} onChange={setLook} />
          {failed && (
            <p role="alert" className="error-box">
              Não foi possível salvar. Tente de novo.
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary sheet-actions-primary"
              disabled={busy}
              aria-busy={busy}
            >
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
