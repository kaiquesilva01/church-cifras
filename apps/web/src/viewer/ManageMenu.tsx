import { useCallback, useRef } from 'react';
import { useDismissable } from '../ui/useDismissable';

export type ManageAction = 'edit' | 'edit-bpm' | 'delete-key' | 'delete-song';

export interface ManageMenuProps {
  /** Key currently open; null when the song has no PDF. */
  keyName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Another panel is open: the button is inert. */
  disabled?: boolean;
  /** Admin da app: nome/cantor, apagar tom e apagar música. */
  canManage: boolean;
  /** Admin da app ou do ministério: definir/editar o BPM. */
  canEditBpm: boolean;
  /** A música já tem BPM (muda o rótulo do item). */
  hasBpm: boolean;
  onSelect: (action: ManageAction) => void;
}

/** Disclosure: a button with aria-expanded that reveals a list of action buttons. */
export function ManageMenu({
  keyName,
  open,
  onOpenChange,
  disabled = false,
  canManage,
  canEditBpm,
  hasBpm,
  onSelect,
}: ManageMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const { onBlur } = useDismissable({ open, onClose: close, root, trigger });

  const choose = (action: ManageAction): void => {
    onOpenChange(false);
    // Dialogs give focus back to the opener: it has to be the button, not the closed item.
    trigger.current?.focus();
    onSelect(action);
  };

  return (
    <div ref={root} className="manage" onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        className="btn"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => onOpenChange(!open)}
      >
        Gerenciar
      </button>
      {open && (
        <div role="group" aria-label="Gerenciar música" className="manage-menu">
          {canEditBpm && (
            <button type="button" className="manage-item" onClick={() => choose('edit-bpm')}>
              {hasBpm ? 'Editar BPM' : 'Definir BPM'}
            </button>
          )}
          {canManage && (
            <button type="button" className="manage-item" onClick={() => choose('edit')}>
              Editar nome e cantor
            </button>
          )}
          {canManage && keyName && (
            <button type="button" className="manage-item" onClick={() => choose('delete-key')}>
              {`Apagar tom ${keyName}`}
            </button>
          )}
          {canManage && (
            <button
              type="button"
              className="manage-item danger"
              onClick={() => choose('delete-song')}
            >
              Apagar música
            </button>
          )}
        </div>
      )}
    </div>
  );
}
