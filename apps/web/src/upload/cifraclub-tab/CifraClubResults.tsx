import { forwardRef, useEffect, useRef } from 'react';
import type { CifraClubCandidate } from '@cifras/chords';
import type { SearchState } from './useCifraClubSearch';

interface Props {
  state: SearchState;
  onPick: (candidate: CifraClubCandidate) => void;
  onRetry: () => void;
  onBack: () => void;
}

const SKELETON_ROWS = [0, 1, 2];

const Skeleton = forwardRef<HTMLDivElement>(function Skeleton(_props, ref) {
  return (
    <div ref={ref} tabIndex={-1} className="entry-card" aria-busy="true">
      <span role="status" className="sr-only">
        Carregando…
      </span>
      {SKELETON_ROWS.map((i) => (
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
});

/** Lista de candidatos e estados de busca e extração (§4). Idle e ready não renderizam nada aqui. */
export function CifraClubResults({ state, onPick, onRetry, onBack }: Props) {
  const focusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    focusRef.current?.focus();
  }, [state.status]);

  switch (state.status) {
    case 'loading':
      return <Skeleton ref={focusRef} />;
    case 'extracting':
      return (
        <>
          <p className="section-count">Buscando a cifra de {state.picked.title}…</p>
          <Skeleton ref={focusRef} />
        </>
      );
    case 'empty':
      return (
        <div ref={focusRef} tabIndex={-1} className="empty-card">
          <p className="empty-card-title">Nenhuma música encontrada para "{state.query}".</p>
        </div>
      );
    case 'error':
      return (
        <div ref={focusRef} tabIndex={-1} role="alert" className="error-box">
          <p>{state.message}</p>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Tentar de novo
          </button>
        </div>
      );
    case 'extract-error':
      return (
        <div ref={focusRef} tabIndex={-1} role="alert" className="error-box">
          <p>{state.message}</p>
          <button type="button" className="btn-primary" onClick={onRetry}>
            Tentar de novo
          </button>
          <button type="button" className="btn" onClick={onBack}>
            Voltar à lista
          </button>
        </div>
      );
    case 'results':
      return (
        <div ref={focusRef} tabIndex={-1} className="entry-card">
          {state.candidates.map((c) => (
            <button key={c.url} type="button" className="entry-row" onClick={() => onPick(c)}>
              <span className="entry-row-text">
                <span className="entry-row-name">{c.title}</span>
                <span className="entry-row-city">{c.artist}</span>
              </span>
            </button>
          ))}
        </div>
      );
    default:
      return null;
  }
}
