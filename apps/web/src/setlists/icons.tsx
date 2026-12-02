/** Ícones de linha do repertório (traço, herdam a cor do texto). Decorativos: o nome acessível fica no botão. */
const SVG_PROPS = {
  viewBox: '0 0 24 24',
  width: 18,
  height: 18,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
} as const;

export function CloseIcon() {
  return (
    <svg {...SVG_PROPS}>
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  );
}

/** Traço de remover (modo Organizar): o "−" da linha. */
export function MinusIcon() {
  return (
    <svg {...SVG_PROPS}>
      <path d="M7 12h10" />
    </svg>
  );
}

/** Alça de arrastar (modo Organizar): seis pontos em 2 x 3, como no Paper. Cor herdada. */
export function DragDotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {[6, 12, 18].map((cy) => (
        <g key={cy}>
          <circle cx={9} cy={cy} r={1.6} />
          <circle cx={15} cy={cy} r={1.6} />
        </g>
      ))}
    </svg>
  );
}

/** Setas ↑↓ do botão Organizar (12g do Paper), à esquerda do texto. */
export function ReorderIcon() {
  return (
    <svg {...SVG_PROPS} width={16} height={16} strokeWidth={2.2}>
      <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5" />
      <path d="M16 5v14M12.5 15.5L16 19l3.5-3.5" />
    </svg>
  );
}

/** Chevron pequeno ao lado do nome: sinaliza que o louvor abre a cifra. */
export function OpenChevronIcon() {
  return (
    <svg {...SVG_PROPS} width={12} height={12} strokeWidth={2.6}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Chevron de voltar, à esquerda do rótulo "Voltar". */
export function BackChevronIcon() {
  return (
    <svg {...SVG_PROPS} width={16} height={16} strokeWidth={2.4}>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

/** Camadas da tela 49 (repertório não encontrado): 30 px, herda a cor do texto. */
export function LayersIcon() {
  return (
    <svg {...SVG_PROPS} width={30} height={30} strokeWidth={2}>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 13l9 5 9-5" />
      <path d="M3 17.5l9 5 9-5" />
    </svg>
  );
}

/** Relógio da linha do ensaio: 14 px, herda a cor do texto. */
export function ClockIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14} strokeWidth={2.2}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
