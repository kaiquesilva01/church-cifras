import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface StepFrameProps {
  title: string;
  text?: string;
  /** Ausente nas boas-vindas, que não contam como passo. */
  progress?: { current: number; total: number };
  eyebrow?: string;
  onBack?: () => void;
  onSkipAll: () => void;
  children: ReactNode;
  actions: ReactNode;
}

/** Estrutura de todo passo: progresso, título, conteúdo e ações sempre no mesmo lugar. */
export function StepFrame({
  title,
  text,
  progress,
  eyebrow,
  onBack,
  onSkipAll,
  children,
  actions,
}: StepFrameProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Cada passo monta de novo: o leitor de tela anuncia o título novo.
  useEffect(() => titleRef.current?.focus(), []);
  return (
    <main className="onb" aria-labelledby={titleId}>
      <div className="onb-top">
        {onBack ? (
          <button type="button" className="onb-link" onClick={onBack}>
            ‹ Voltar
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="onb-link" onClick={onSkipAll}>
          Pular
        </button>
      </div>
      {progress && (
        <div className="onb-progress">
          <p className="eyebrow">{`Passo ${progress.current} de ${progress.total}`}</p>
          <span className="onb-track" aria-hidden="true">
            {Array.from({ length: progress.total }, (_, i) => (
              <span key={i} className={i < progress.current ? 'onb-bar is-on' : 'onb-bar'} />
            ))}
          </span>
        </div>
      )}
      <header className="entry-head">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 ref={titleRef} id={titleId} tabIndex={-1} className="screen-title">
          {title}
        </h1>
        {text && <p className="entry-text">{text}</p>}
      </header>
      <div className="onb-content">{children}</div>
      <div className="onb-actions">{actions}</div>
    </main>
  );
}
