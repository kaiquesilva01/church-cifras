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

// Path do ícone tag do Feather Icons (MIT), de Cole Bemis — adaptado ao strokeWidth do projeto.
const TAG_PATH =
  'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z';

/** Lixeira de 18 px, traço 2: ícone de remover (linhas de Funções e de Minha indisponibilidade). */
export function TrashIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
    </svg>
  );
}

/** Etiqueta de 20 px, traço 1,9: ícone do botão de cabeçalho (ScreenHeader.actions), Funções da escala. */
export function TagIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TAG_PATH} />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
  );
}

/** Calendário com um X vermelho: atalho "Minha indisponibilidade" no cabeçalho da Escala. 20 px, traço 1,9. */
export function UnavailableIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line className="unavailable-icon-x" x1="9.5" y1="13.5" x2="14.5" y2="18.5" />
      <line className="unavailable-icon-x" x1="14.5" y1="13.5" x2="9.5" y2="18.5" />
    </svg>
  );
}
