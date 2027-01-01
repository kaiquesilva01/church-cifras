import { useState } from 'react';
import type { AgendaScope } from '../agenda/AgendaContext';
import { RoleTile } from '../agenda/icons';
import { rolesBySection } from '../agenda/roleLook';
import { ROLES_PER_MEMBER_MAX } from '../agenda/roles';
import { useAlive } from './useAlive';
import type { MyRoles } from './useMyRoles';
import { StepFrame, type StepFrameProps } from './StepFrame';

const FALLBACK = 'Não foi possível salvar. Tente de novo.';
const OFFLINE = 'Você está sem internet. Conecte-se para salvar ou continue sem escolher.';
const LIMIT = `Escolha até ${ROLES_PER_MEMBER_MAX} funções.`;

type Frame = Pick<StepFrameProps, 'progress' | 'onBack' | 'onSkipAll'>;

/** "O que você faz?": a pessoa marca as próprias funções na escala. */
export function RolesStep({
  scope,
  data,
  frame,
  onRetry,
  onSaved,
  onNext,
}: {
  scope: AgendaScope;
  data: MyRoles;
  frame: Frame;
  onRetry: () => void;
  onSaved: (roles: string[]) => void;
  onNext: () => void;
}) {
  // `null` até a pessoa mexer: vale o que já está gravado.
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useAlive();
  const mine = data.status === 'ready' ? data.mine : [];
  const selected = picked ?? new Set(mine);

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setError(null);
    setPicked(next);
  }

  async function save() {
    if (picked === null) {
      onNext();
      return;
    }
    if (picked.size > ROLES_PER_MEMBER_MAX) {
      setError(LIMIT);
      return;
    }
    // Sem conexão a gravação do Firestore fica esperando, sem dar erro.
    if (!navigator.onLine) {
      setError(OFFLINE);
      return;
    }
    const roles = [...picked];
    setBusy(true);
    setError(null);
    try {
      await scope.api.setMemberRoles(scope.ministryId, scope.userId, roles);
    } catch {
      setError(FALLBACK);
      setBusy(false);
      return;
    }
    onSaved(roles);
    // Saiu do passo enquanto gravava (Pular, Voltar, Agora não): fica onde a pessoa está.
    if (alive.current) onNext();
  }

  return (
    <StepFrame
      {...frame}
      title="O que você faz?"
      text="Marque as funções em que você serve. Isso ajuda quem monta a escala."
      actions={
        <>
          {error && (
            <p role="alert" className="error-box">
              {error}
            </p>
          )}
          {data.status === 'ready' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void save()}
            >
              {busy ? 'Salvando…' : 'Continuar'}
            </button>
          )}
          <button type="button" className="onb-link" onClick={onNext}>
            Agora não
          </button>
        </>
      }
    >
      {data.status === 'loading' && (
        <div className="onb-options" aria-busy="true">
          <span role="status" className="sr-only">
            Carregando…
          </span>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="onb-option" aria-hidden="true">
              <span className="skeleton skeleton-tile" />
              <span className="skeleton skeleton-title" style={{ width: 88 }} />
            </span>
          ))}
        </div>
      )}
      {data.status === 'error' && (
        <div role="alert" className="error-box">
          <span>Não foi possível carregar as funções.</span>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Tentar de novo
          </button>
        </div>
      )}
      {data.status === 'ready' &&
        rolesBySection(data.roles).map((group) => (
          <fieldset key={group.section} className="onb-group" disabled={busy}>
            <legend className="section-eyebrow">{group.label}</legend>
            <div className="onb-options">
              {group.roles.map((role) => (
                <label key={role.id} className="onb-option">
                  <input
                    type="checkbox"
                    checked={selected.has(role.id)}
                    onChange={() => toggle(role.id)}
                  />
                  <RoleTile role={role} />
                  <span className="onb-option-name">{role.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
    </StepFrame>
  );
}
