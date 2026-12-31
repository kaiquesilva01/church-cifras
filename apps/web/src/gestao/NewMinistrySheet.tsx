import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { messageFor } from '../ministries/callable';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { validateMinistryForm, type MinistryFormErrors } from './validateMinistryForm';

export type MinistryDraft = { id: string; name: string; city: string };

export interface NewMinistrySheetProps {
  api: MinistriesApi;
  /** Nomes já existentes (para checar duplicado). Na edição, o próprio nome é ignorado. */
  existingNames: string[];
  /** Presente: modo edição (título "Editar ministério", campos preenchidos, "Salvar"). */
  editing?: MinistryDraft;
  /** Elemento que abriu a folha (o foco volta a ele ao fechar). */
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onDone: (result: MinistryDraft) => void;
}

const FALLBACK = 'Não foi possível salvar. Tente de novo.';

/** Folha 44 (criar) e a mesma folha em modo edição (Detalhe 45). Esc, Cancelar e toque no scrim fecham. */
export function NewMinistrySheet({
  api,
  existingNames,
  editing,
  returnTo,
  onClose,
  onDone,
}: NewMinistrySheetProps) {
  const titleId = useId();
  const nameId = useId();
  const cityId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(editing?.name ?? '');
  const [city, setCity] = useState(editing?.city ?? '');
  const [errors, setErrors] = useState<MinistryFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const others = editing ? existingNames.filter((n) => n !== editing.name) : existingNames;
    const found = validateMinistryForm({ name, city }, others);
    setErrors(found ?? {});
    if (found) return;
    const value = { name: name.trim(), city: city.trim() };
    setBusy(true);
    setServerError(null);
    try {
      if (editing) {
        await api.callable.updateMinistry(editing.id, value.name, value.city);
        onDone({ id: editing.id, ...value });
      } else {
        const { ministryId } = await api.callable.createMinistry(value.name, value.city);
        onDone({ id: ministryId, ...value });
      }
    } catch (err) {
      setServerError(messageFor(err, FALLBACK));
      setBusy(false);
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
          {editing ? 'Editar ministério' : 'Novo ministério'}
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={nameId}>Nome</label>
            <input
              id={nameId}
              ref={nameRef}
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? `${nameId}-err` : undefined}
              disabled={busy}
            />
            {errors.name && (
              <p id={`${nameId}-err`} className="field-error">
                {errors.name}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={cityId}>Cidade</label>
            <input
              id={cityId}
              className="input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              aria-invalid={errors.city ? true : undefined}
              aria-describedby={errors.city ? `${cityId}-err` : undefined}
              disabled={busy}
            />
            {errors.city && (
              <p id={`${cityId}-err`} className="field-error">
                {errors.city}
              </p>
            )}
          </div>
          {!editing && (
            <p className="field-help">
              O ministério nasce sem membros e com as funções da escala prontas. O líder pede para
              entrar, você aprova e toca em Tornar admin.
            </p>
          )}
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
              {editing ? 'Salvar' : 'Criar ministério'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
