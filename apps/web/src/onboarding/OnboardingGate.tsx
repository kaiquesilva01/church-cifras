import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../auth/useAuth';
import type { OnboardingStep, OnboardingStore } from './types';

const OnboardingFlow = lazy(() =>
  import('./OnboardingFlow').then((m) => ({ default: m.OnboardingFlow })),
);

/** Espera máxima pela leitura da conta. Passou disso, o app abre e o onboarding fica para depois. */
export const READ_TIMEOUT_MS = 4000;

type Status =
  { kind: 'checking' } | { kind: 'open'; step: OnboardingStep; done: boolean } | { kind: 'closed' };

/** O onboarding falhou ao carregar ou quebrou: abre o app, nunca prende a pessoa. */
class OpenAppOnError extends Component<
  { app: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.app : this.props.children;
  }
}

const Loading = () => (
  <p role="status" className="status">
    Carregando…
  </p>
);

/**
 * Mostra o onboarding no lugar do app, uma vez por conta, para quem tem ministério. Só quando a
 * sessão começa pela Início: link direto (cifra, repertório, aviso) abre o destino.
 */
export function OnboardingGate({
  store,
  children,
}: {
  store: OnboardingStore | null;
  children: ReactNode;
}) {
  const uid = useAuth().user?.uid;
  if (!store || !uid) return children;
  return (
    <AccountGate key={uid} uid={uid} store={store}>
      {children}
    </AccountGate>
  );
}

function AccountGate({
  uid,
  store,
  children,
}: {
  uid: string;
  store: OnboardingStore;
  children: ReactNode;
}) {
  const { ministry, ministryPending } = useAuth();
  const { pathname, search } = useLocation();
  const atHome = pathname === '/' && search === '';
  const [status, setStatus] = useState<Status>(() => ({
    kind: atHome && !store.isDoneHere(uid) ? 'checking' : 'closed',
  }));
  const checking = status.kind === 'checking';
  const hasMinistry = ministry !== null;

  useEffect(() => {
    if (!checking || !hasMinistry) return;
    let active = true;
    const settle = (next: Status) => {
      if (!active) return;
      active = false;
      setStatus(next);
    };
    const timer = setTimeout(() => settle({ kind: 'closed' }), READ_TIMEOUT_MS);
    store.read(uid).then(
      ({ step, done }) => settle(done ? { kind: 'closed' } : { kind: 'open', step, done }),
      (error: unknown) => {
        console.warn('Falha ao ler o onboarding', error);
        settle({ kind: 'closed' });
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [checking, hasMinistry, store, uid]);

  // O último passo já conta como concluído: sair dele por um link encerra o onboarding.
  if (status.kind === 'open' && (status.done || status.step === 'next') && !atHome)
    setStatus({ kind: 'closed' });

  // Os atalhos do admin abrem outras telas; ao voltar à Início, o passo continua de onde estava.
  if (status.kind === 'closed' || !atHome) return children;
  if (status.kind === 'checking') return hasMinistry || ministryPending ? <Loading /> : children;
  if (!ministry) return children;

  return (
    <OpenAppOnError app={children}>
      <Suspense fallback={<Loading />}>
        <OnboardingFlow
          ministry={ministry}
          step={status.step}
          onStep={(step) => {
            // Voltar do último passo não desfaz a conclusão.
            const done = status.done || step === 'next';
            store.save(uid, { step, done });
            setStatus({ kind: 'open', step, done });
          }}
          onFinish={() => {
            store.save(uid, { step: status.step, done: true });
            setStatus({ kind: 'closed' });
          }}
        />
      </Suspense>
    </OpenAppOnError>
  );
}
