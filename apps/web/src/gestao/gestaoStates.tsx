import { useCallback, useEffect, useState } from 'react';

export const LOAD_ERROR = 'Não foi possível carregar. Tente de novo.';

export function membrosLabel(n: number): string {
  return n === 1 ? '1 membro' : `${n} membros`;
}

export function pedidosLabel(n: number): string {
  return n === 1 ? '1 pedido' : `${n} pedidos`;
}

export function ministeriosLabel(n: number): string {
  return n === 1 ? '1 ministério' : `${n} ministérios`;
}

/**
 * Carrega dados com "Tentar de novo". `load` deve ser estável (useCallback). Um erro não apaga
 * dados já mostrados: quem decide se mostra o erro ou a lista é a tela.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: boolean }>({
    data: null,
    error: false,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setState({ data, error: false });
      },
      () => {
        if (active) setState((s) => ({ ...s, error: true }));
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const setData = useCallback(
    (update: (data: T) => T) =>
      setState((s) => (s.data === null ? s : { data: update(s.data), error: false })),
    [],
  );
  return { data: state.data, error: state.error, reload, setData };
}

/** Esqueleto de lista (tela 50): carregando, com texto oculto para leitor de tela. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="entry-card" aria-busy="true">
      <span role="status" className="sr-only">
        Carregando…
      </span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="entry-row" aria-hidden="true">
          <span className="skeleton skeleton-tile" />
          <span className="entry-row-text">
            <span className="skeleton skeleton-title" />
            <span className="skeleton skeleton-line" />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Caixa de erro da tela com "Tentar de novo". */
export function LoadError({
  onRetry,
  message = LOAD_ERROR,
}: {
  onRetry: () => void;
  message?: string;
}) {
  return (
    <div role="alert" className="error-box">
      <span>{message}</span>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  );
}
