import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi, RoleLook } from './agendaApi';
import { guessLook } from './roleLook';
import { RoleLookFields } from './RoleLookFields';
import { checkRoleName, normalizeRoleId, type RoleNameError } from './roles';
import type { Role } from './types';

export interface NovaFuncaoSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  existingIds: ReadonlySet<string>;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onCreated: (role: Role) => void;
}

const MESSAGES: Record<RoleNameError, string> = {
  empty: 'Digite o nome da função.',
  'too-long': 'Use até 40 caracteres.',
  'no-letters': 'Use pelo menos uma letra ou número.',
  duplicate: 'Já existe uma função com esse nome.',
};
export const CREATE_FALLBACK = 'Não foi possível criar a função. Tente de novo.';

const SUGGESTIONS = ['Violão', 'Sonoplastia', 'Projeção', 'Transmissão'];

const isPermissionDenied = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';

export function NovaFuncaoSheet({
  api,
  ministryId,
  createdBy,
  existingIds,
  returnTo,
  onClose,
  onCreated,
}: NovaFuncaoSheetProps) {
  const titleId = useId();
  const nameId = useId();
  const errorId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  /** Só o que a pessoa escolheu; o resto acompanha o nome digitado. */
  const [chosen, setChosen] = useState<Partial<RoleLook>>({});
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const look: RoleLook = { ...guessLook(normalizeRoleId(name) ?? ''), ...chosen };
  const suggestions = SUGGESTIONS.filter((s) => !existingIds.has(normalizeRoleId(s) ?? ''));

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = checkRoleName(name, existingIds);
    setFieldError(problem ? MESSAGES[problem] : null);
    if (problem) {
      nameRef.current?.focus();
      return;
    }
    const trimmed = name.trim();
    const id = normalizeRoleId(trimmed);
    if (id === null) return; // checkRoleName já cobriu; só para o tipo.
    setBusy(true);
    setServerError(null);
    try {
      await api.createRole(ministryId, { id, name: trimmed, ...look, createdBy });
      onCreated({ id, name: trimmed, ...look, createdAt: null, createdBy });
    } catch (error) {
      setBusy(false);
      if (isPermissionDenied(error)) {
        // D4: o doc já existe e update é negado, então é duplicata, não permissão.
        setFieldError(MESSAGES.duplicate);
      } else {
        setServerError(CREATE_FALLBACK);
      }
    }
  }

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
          Nova função
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={nameId}>Nome</label>
            <input
              id={nameId}
              ref={nameRef}
              className="input"
              value={name}
              placeholder="Ex.: Violão, Sonoplastia, Projeção…"
              onChange={(e) => setName(e.target.value)}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? errorId : undefined}
              disabled={busy}
            />
            {fieldError && (
              <p id={errorId} className="field-error">
                {fieldError}
              </p>
            )}
          </div>
          {suggestions.length > 0 && (
            <div className="funcao-sugestoes" role="group" aria-label="Sugestões de nome">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="funcao-sugestao"
                  disabled={busy}
                  onClick={() => {
                    setName(suggestion);
                    setFieldError(null);
                    nameRef.current?.focus();
                  }}
                >
                  <span aria-hidden="true">+ </span>
                  {suggestion}
                </button>
              ))}
            </div>
          )}
          <RoleLookFields
            value={look}
            disabled={busy}
            onChange={(next) =>
              setChosen((prev) => ({
                ...prev,
                ...(next.section !== look.section ? { section: next.section } : {}),
                ...(next.icon !== look.icon ? { icon: next.icon } : {}),
              }))
            }
          />
          {serverError && (
            <p role="alert" className="error-box">
              {serverError}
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
              Criar função
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
