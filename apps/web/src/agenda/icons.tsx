import type { ReactNode } from 'react';
import { iconOf, sectionOf } from './roleLook';
import type { Role, RoleIconId } from './types';

/** Ícones de linha da Escala (traço, herdam a cor do texto). Decorativos: o nome fica no texto ao lado. */
function Icon({ size = 16, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const ROLE_ICON: Record<RoleIconId, ReactNode> = {
  microfone: (
    <>
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8" />
    </>
  ),
  coroa: <path d="M2 18h20l-2-11-5 4-3-6-3 6-5-4-2 11z" />,
  coral: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.4a5 5 0 0 1 3 4.6v1" />
    </>
  ),
  // Corpo com dois chifres e captadores.
  guitarra: (
    <>
      <path d="M12.6 11.4 19 5M17.5 3.5l3 3 1-1.5-2.5-2.5z" />
      <path d="M10.2 7.6c.3 1.5-.3 2.5-1.5 3-2.8.9-6.2 1.9-6.2 5.9a5 5 0 0 0 5 5c4 0 5-3.4 5.9-6.2.5-1.2 1.5-1.8 3-1.5" />
      <path d="M12.6 11.4 10.2 7.6M12.6 11.4l3.8 2.4M7 14.5l2.5 2.5M5.2 16.3l2.5 2.5" />
    </>
  ),
  // Corpo em oito com a boca redonda.
  violao: (
    <>
      <path d="M13 11l6-6M17.8 3.6l2.6 2.6 1.1-1.1-2.6-2.6z" />
      <path d="M8.6 10.6a3.6 3.6 0 0 1 4.8 4.8c-.5 1-.3 1.9-.2 3a5 5 0 1 1-7.6-7.6c1.1.1 2 .3 3-.2z" />
      <circle cx="9.8" cy="14.2" r="1.6" />
    </>
  ),
  // Braço longo, corpo pequeno e as quatro tarraxas.
  baixo: (
    <>
      <path d="M9.5 14.5 20 4M17.2 3.2l1.2 1.2M20.8 6.8l-1.2-1.2M15 5.4l1.2 1.2M18.6 9l-1.2-1.2" />
      <path d="M8 11.8c-2.5.4-5 1.8-5 5.2a4 4 0 0 0 4 4c3.4 0 4.8-2.5 5.2-5" />
      <path d="M8 11.8l1.5 2.7 2.7 1.5M6 16l2 2" />
    </>
  ),
  bateria: (
    <>
      <path d="M2.5 2.5 9 8M21.5 2.5 15 8" />
      <ellipse cx="12" cy="10" rx="9" ry="3.5" />
      <path d="M3 10v7c0 2 4 3.5 9 3.5s9-1.5 9-3.5v-7M7.5 13.2v7M16.5 13.2v7" />
    </>
  ),
  teclado: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M7 12v7M12 12v7M17 12v7M5.8 5v7h2.4V5M10.8 5v7h2.4V5M15.8 5v7h2.4V5" />
    </>
  ),
  sopro: (
    <>
      <path d="M3 9v6M3 12h11c3 0 5-2 7-5v10c-2-3-4-5-7-5" />
      <path d="M7 12v3a2.5 2.5 0 0 0 2.5 2.5h1A2.5 2.5 0 0 0 13 15v-3M8 12V8M10 12V8M12 12V8" />
    </>
  ),
  cordas: (
    <>
      <path d="M12 2v13M10.5 3.5h3M10 15h4" />
      <path d="M12 6.5c-2.5 0-4 1.3-4 3 0 1.2.8 1.7.8 2.5S7 13.8 7 16.5C7 19.5 9 22 12 22s5-2.5 5-5.5c0-2.7-1.8-3.7-1.8-4.5s.8-1.3.8-2.5c0-1.7-1.5-3-4-3z" />
    </>
  ),
  biblia: (
    <>
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      <path d="M12.5 5v8M9.8 7.8h5.4" />
    </>
  ),
  som: <path d="M5 21v-6M5 11V3M12 21v-9M12 8V3M19 21v-4M19 13V3M2.5 15h5M9.5 8h5M16.5 17h5" />,
  fone: (
    <path d="M3 18v-6a9 9 0 0 1 18 0v6M21 18.5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 18.5a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
  ),
  projecao: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  camera: (
    <>
      <rect x="1.5" y="5.5" width="14.5" height="13" rx="2" />
      <path d="M22.5 8 16 12l6.5 4z" />
    </>
  ),
  luz: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  nota: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
};

export function RoleGlyph({ icon, size }: { icon: RoleIconId; size?: number }) {
  return <Icon size={size}>{ROLE_ICON[icon]}</Icon>;
}

/** Quadrado de 32 px com o ícone da função, na cor da seção. */
export function RoleTile({ role }: { role: Pick<Role, 'id' | 'section' | 'icon'> }) {
  return (
    <span className={`equipe-icone equipe-icone--${sectionOf(role)}`}>
      <RoleGlyph icon={iconOf(role)} />
    </span>
  );
}

export const CalendarIcon = () => (
  <Icon size={14}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </Icon>
);
export const ClockIcon = () => (
  <Icon size={14}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </Icon>
);
export const ShareIcon = () => (
  <Icon size={18}>
    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" />
  </Icon>
);
export const PencilIcon = () => (
  <Icon>
    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </Icon>
);
export const RepeatIcon = () => (
  <Icon size={14}>
    <path d="M1 4v6h6M3.5 15a9 9 0 1 0 2.1-9.4L1 10" />
  </Icon>
);
export const PlusIcon = () => (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const CheckIcon = () => (
  <Icon size={18}>
    <path d="M20 6 9 17l-5-5" />
  </Icon>
);
