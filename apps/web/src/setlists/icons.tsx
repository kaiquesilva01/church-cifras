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

/** Traço de remover (modo Organizar): o "−" de 14 px sobre o disco vermelho. */
export function MinusIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14} strokeWidth={3}>
      <path d="M6 12h12" />
    </svg>
  );
}

/** Alça de arrastar (modo Organizar): seis pontos em 2 x 3, como no Paper. Cor herdada. */
export function DragDotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {[6, 12, 18].map((cy) => (
        <g key={cy}>
          <circle cx={9} cy={cy} r={1.7} />
          <circle cx={15} cy={cy} r={1.7} />
        </g>
      ))}
    </svg>
  );
}

/** Setas ↑↓ do botão Organizar (12g do Paper), à esquerda do texto. */
export function ReorderIcon() {
  return (
    <svg {...SVG_PROPS} width={15} height={15} strokeWidth={2.2}>
      <path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" />
    </svg>
  );
}

/** Três pontos do menu ⋯ (preenchidos, 17 px). Cor herdada. */
export function DotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={17}
      height={17}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={5} cy={12} r={1.8} />
      <circle cx={12} cy={12} r={1.8} />
      <circle cx={19} cy={12} r={1.8} />
    </svg>
  );
}

/** Mais do botão Adicionar (18 px, traço 2.6). */
export function PlusIcon() {
  return (
    <svg {...SVG_PROPS} width={18} height={18} strokeWidth={2.6}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Quadrado do ■ de parar (12 px, preenchido). Cor herdada. */
export function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width={12} height={12} aria-hidden="true" focusable="false">
      <rect x={5} y={5} width={14} height={14} rx={2.5} fill="currentColor" />
    </svg>
  );
}

/** Chevron no fim da linha: sinaliza que o louvor abre a cifra (18 px, traço 2.4). */
export function RowChevronIcon() {
  return (
    <svg {...SVG_PROPS} width={18} height={18} strokeWidth={2.4}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Alto-falante da faixa de volume (18 px): o mesmo para o pad e o metrônomo. */
export function SpeakerIcon() {
  return (
    <svg {...SVG_PROPS} width={18} height={18} strokeWidth={2}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
    </svg>
  );
}

/** Pad no círculo do bloco (14 px, três barras de traço 3). */
export function PadBlockIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14} strokeWidth={3}>
      <path d="M6 20V10M12 20V4M18 20v-8" />
    </svg>
  );
}

/** Metrônomo no círculo do bloco (16 px, traço 2.2). */
export function MetronomeBlockIcon() {
  return (
    <svg {...SVG_PROPS} width={16} height={16}>
      <path d="M9 3h6l4 18H5L9 3z" />
      <path d="M12 15l5-8" />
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

/** Sino dos lembretes do ensaio: 14 px, herda a cor do texto. */
export function BellIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

/** Setas do campo de escolha (select): 14 px, herda a cor do texto. */
export function UpDownIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14}>
      <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
    </svg>
  );
}

/** Relógio da linha do ensaio: 14 px, traço 2.4, herda a cor do texto. */
export function ClockIcon() {
  return (
    <svg {...SVG_PROPS} width={14} height={14} strokeWidth={2.4}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
