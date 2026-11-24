import type { ReactNode } from 'react';

/** Chevron de fim de linha de menu (ícone de 18px, traço 2,4). */
export const CHEVRON = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    aria-hidden="true"
  >
    <polyline points="9 18 15 12 9 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Caixa de ícone de linha de menu (`.menu-icon`); `children` são os traços do SVG de 24x24. */
export function MenuIcon({ children }: { children: ReactNode }) {
  return (
    <span className="menu-icon" aria-hidden="true">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </span>
  );
}
