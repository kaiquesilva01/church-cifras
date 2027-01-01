import { useEffect, useState } from 'react';

/** Depois disto a pessoa pode desistir de esperar. */
export const SLOW_MS = 4000;

/** Espera do onboarding: nunca uma tela vazia, e com saída para o app se demorar ou falhar. */
export function OnboardingLoading({
  onOpenApp,
  problem,
}: {
  onOpenApp?: () => void;
  /** Por que não abriu. Só o site de teste mostra; em produção o app abre direto. */
  problem?: string;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="onb onb-loading">
      <span className="login-mark" aria-hidden="true">
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      </span>
      {problem ? (
        <p role="alert" className="onb-note">
          O onboarding não abriu. Motivo: {problem}
        </p>
      ) : (
        <>
          <p role="status" className="onb-loading-text">
            Preparando o app…
          </p>
          <span className="onb-loading-track" aria-hidden="true" />
        </>
      )}
      {onOpenApp && (slow || problem) && (
        <button type="button" className="onb-link" onClick={onOpenApp}>
          Abrir o app
        </button>
      )}
    </main>
  );
}
