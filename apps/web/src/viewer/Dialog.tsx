import { useRef, type ReactNode } from 'react';
import { useFocusTrap } from './useFocusTrap';

export interface DialogProps {
  titleId: string;
  onClose: () => void;
  /** An operation is running: Escape does nothing. */
  busy?: boolean;
  /** Element to return focus to on close (see useFocusTrap). */
  opener?: HTMLElement | null;
  /** 'top' for windows whose height follows a search: they stay put and above the keyboard. */
  align?: 'center' | 'top';
  children: ReactNode;
}

/** Modal shell: focus moves in, returns to the opener on close; Esc closes; Tab stays inside. */
export function Dialog({
  titleId,
  onClose,
  busy = false,
  opener,
  align = 'center',
  children,
}: DialogProps) {
  const root = useRef<HTMLDivElement>(null);

  useFocusTrap(root, { onEscape: onClose, busy, opener });

  return (
    <div className={align === 'top' ? 'dialog-backdrop dialog-backdrop-top' : 'dialog-backdrop'}>
      <div
        ref={root}
        tabIndex={-1}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        {children}
      </div>
    </div>
  );
}
