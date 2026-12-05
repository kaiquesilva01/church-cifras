import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';

export interface UndoToastProps {
  /** Texto curto; pode trazer marcação (ex.: o título em negrito). */
  message: ReactNode;
  actionLabel: string;
  onAction(): void;
  onExpire(): void;
  durationMs?: number;
  /** Leva o foco ao botão de ação ao aparecer (ex.: depois de remover em Organizar). */
  autoFocus?: boolean;
}

/**
 * Aviso curto com uma ação (ex.: "Desfazer"). O tempo para enquanto o ponteiro
 * está em cima ou o foco está dentro, e continua de onde parou. O pai troca o
 * aviso dando um `key` novo.
 */
export function UndoToast({
  message,
  actionLabel,
  onAction,
  onExpire,
  durationMs = 5000,
  autoFocus = false,
}: UndoToastProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const actionRef = useRef<HTMLButtonElement>(null);
  // O foco que o próprio autoFocus põe (síncrono) não pausa o tempo: senão o aviso nunca some.
  const autoFocusing = useRef(false);
  useEffect(() => {
    if (!autoFocus) return;
    autoFocusing.current = true;
    actionRef.current?.focus();
    autoFocusing.current = false;
  }, [autoFocus]);
  const paused = hovered || focused;
  const remaining = useRef(durationMs);
  const expired = useRef(false);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });
  useEffect(() => {
    if (paused || expired.current) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => {
      expired.current = true;
      onExpireRef.current();
    }, remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused]);

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
  };

  return (
    <div
      role="status"
      className="undo-toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => {
        if (!autoFocusing.current) setFocused(true);
      }}
      onBlur={onBlur}
    >
      <span className="undo-toast-message">{message}</span>
      <button ref={actionRef} type="button" className="undo-toast-action" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
