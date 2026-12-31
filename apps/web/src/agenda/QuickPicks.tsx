export interface QuickPick {
  label: string;
  value: string;
}

/** Atalhos de um toque embaixo de um campo. O que bate com o valor do campo fica marcado. */
export function QuickPicks({
  label,
  picks,
  value,
  onPick,
}: {
  /** Nome do grupo para o leitor de tela. */
  label: string;
  picks: readonly QuickPick[];
  value: string;
  onPick: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="passo-atalhos">
      {picks.map((pick) => (
        <button
          key={pick.value}
          type="button"
          className="passo-atalho"
          aria-pressed={pick.value === value}
          onClick={() => onPick(pick.value)}
        >
          {pick.label}
        </button>
      ))}
    </div>
  );
}
