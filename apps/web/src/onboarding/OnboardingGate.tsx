import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { OnboardingLoading } from './OnboardingLoading';
import type { OnboardingStep, OnboardingStore } from './types';

const OnboardingFlow = lazy(() =>
  import('./OnboardingFlow').then((m) => ({ default: m.OnboardingFlow })),
);

/** Espera máxima pela leitura da conta. Passou disso, o app abre e o onboarding fica para depois. */
export const READ_TIMEOUT_MS = 12000;

type Status =
  | { kind: 'checking' }
  /** Vai abrir, mas a sessão começou em outra aba: leva à Início antes. */
  | { kind: 'opening'; step: OnboardingStep; done: boolean }
  | { kind: 'open'; step: OnboardingStep; done: boolean }
  | { kind: 'failed'; reason: string }
  | { kind: 'closed' };

const describeError = (error: unknown): string => {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return String(code ?? message ?? error);
};

/** O onboarding falhou ao carregar ou quebrou: abre o app, nunca prende a pessoa. */
class OpenAppOnError extends Component<
  { app: ReactNode; explain: boolean; onOpenApp: () => void; children: ReactNode },
  { problem: string | null }
> {
  state = { problem: null };

  static getDerivedStateFromError(error: unknown): { problem: string } {
    return { problem: describeError(error) };
  }

  componentDidCatch(): void {
    // Encerra nesta sessão: sem isto, cada volta à Início tentaria de novo e remontaria o app.
    if (!this.props.explain) this.props.onOpenApp();
  }

  render() {
    const { app, explain, onOpenApp, children } = this.props;
    if (this.state.problem === null) return children;
    return explain ? <OnboardingLoading problem={this.state.problem} onOpenApp={onOpenApp} /> : app;
  }
}

/**
 * As abas da barra inferior. O app volta à última em que a pessoa estava (aba do navegador, login),
 * então começar por qualquer uma vale como abrir o app. `/agenda?aba=` é destino de aviso.
 */
function isTabScreen(pathname: string, search: string): boolean {
  if (pathname === '/') return true;
  return search === '' && ['/agenda', '/pad', '/mais'].includes(pathname);
}

/**
 * Mostra o onboarding no lugar do app, uma vez por conta, para quem tem ministério. Só quando a
 * sessão começa por uma aba: link direto (cifra, repertório, aviso) abre o destino.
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
  const atTab = isTabScreen(pathname, search);
  const [status, setStatus] = useState<Status>(() => ({
    kind: atTab && !store.isDoneHere(uid) ? 'checking' : 'closed',
  }));
  const checking = status.kind === 'checking';
  const hasMinistry = ministry !== null;
  const explain = store.explainFailures === true;
  const close = () => setStatus({ kind: 'closed' });

  useEffect(() => {
    if (!checking || !hasMinistry) return;
    let active = true;
    const settle = (next: Status) => {
      if (!active) return;
      active = false;
      setStatus(next);
    };
    const fail = (reason: string) =>
      settle(explain ? { kind: 'failed', reason } : { kind: 'closed' });
    const timer = setTimeout(() => fail('a leitura da conta demorou demais'), READ_TIMEOUT_MS);
    store.read(uid).then(
      ({ step, done }) => settle(done ? { kind: 'closed' } : { kind: 'opening', step, done }),
      (error: unknown) => {
        console.warn('Falha ao ler o onboarding', error);
        fail(describeError(error));
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [checking, hasMinistry, store, uid, explain]);

  if (status.kind === 'opening') {
    if (atHome) setStatus({ ...status, kind: 'open' });
    // Foi para um link direto enquanto a conta era lida: o destino vale mais.
    else if (!atTab) setStatus({ kind: 'closed' });
  }

  // O último passo já conta como concluído: sair dele por um link encerra o onboarding.
  if (status.kind === 'open' && (status.done || status.step === 'next') && !atHome)
    setStatus({ kind: 'closed' });

  // Os atalhos do admin abrem outras telas; ao voltar à Início, o passo continua de onde estava.
  if (status.kind === 'closed') return children;
  if (status.kind === 'opening')
    return (
      <>
        {!atHome && <Navigate to="/" replace />}
        <OnboardingLoading />
      </>
    );
  if (status.kind === 'open' ? !atHome : !atTab) return children;
  if (status.kind === 'failed')
    return <OnboardingLoading problem={status.reason} onOpenApp={close} />;
  if (status.kind === 'checking')
    return hasMinistry || ministryPending ? <OnboardingLoading onOpenApp={close} /> : children;
  if (!ministry) return children;

  return (
    <OpenAppOnError app={children} explain={explain} onOpenApp={close}>
      <Suspense fallback={<OnboardingLoading onOpenApp={close} />}>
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
