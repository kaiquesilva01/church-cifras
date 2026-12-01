import { useId, useRef, useState } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { AccentBlocks } from './AccentBlocks';
import {
  type Accent,
  cycleAccent,
  DENOMINATORS,
  type Denominator,
  NUMERATOR_MAX,
  NUMERATOR_MIN,
  resizeAccents,
} from './pattern';

export interface CompassoSheetProps {
  open: boolean;
  numerator: number;
  denominator: Denominator;
  accents: readonly Accent[];
  onConfirm(value: { numerator: number; denominator: Denominator; accents: Accent[] }): void;
  onClose(): void;
}

/** Folha da fórmula de compasso: tambor do numerador e do denominador, e os blocos de acento. Fechada, não renderiza nada. */
export function CompassoSheet(props: CompassoSheetProps) {
  if (!props.open) return null;
  return <CompassoSheetBody {...props} />;
}

function CompassoSheetBody({
  numerator: initialNumerator,
  denominator: initialDenominator,
  accents: initialAccents,
  onConfirm,
  onClose,
}: Omit<CompassoSheetProps, 'open'>) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [numerator, setNumerator] = useState(initialNumerator);
  const [denominator, setDenominator] = useState<Denominator>(initialDenominator);
  const [accents, setAccents] = useState<Accent[]>([...initialAccents]);

  useFocusTrap(rootRef, { onEscape: onClose });

  const denominatorIndex = DENOMINATORS.indexOf(denominator);

  function changeNumerator(next: number) {
    const clamped = Math.min(NUMERATOR_MAX, Math.max(NUMERATOR_MIN, next));
    setNumerator(clamped);
    setAccents(resizeAccents(accents, clamped));
  }

  function changeDenominator(step: number) {
    const next = DENOMINATORS[denominatorIndex + step];
    if (next !== undefined) setDenominator(next);
  }

  function confirm() {
    onConfirm({ numerator, denominator, accents });
    onClose();
  }

  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet met-compasso-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Fórmula de compasso
        </h2>
        <div className="met-drum">
          <div className="met-drum-col">
            <button
              type="button"
              className="met-drum-btn"
              aria-label="Mais tempos"
              disabled={numerator >= NUMERATOR_MAX}
              onClick={() => changeNumerator(numerator + 1)}
            >
              ▲
            </button>
            <output className="met-drum-value" aria-label="Numerador">
              {numerator}
            </output>
            <button
              type="button"
              className="met-drum-btn"
              aria-label="Menos tempos"
              disabled={numerator <= NUMERATOR_MIN}
              onClick={() => changeNumerator(numerator - 1)}
            >
              ▼
            </button>
          </div>
          <div className="met-drum-col">
            <button
              type="button"
              className="met-drum-btn"
              aria-label="Denominador anterior"
              disabled={denominatorIndex <= 0}
              onClick={() => changeDenominator(-1)}
            >
              ▲
            </button>
            <output className="met-drum-value" aria-label="Denominador">
              {denominator}
            </output>
            <button
              type="button"
              className="met-drum-btn"
              aria-label="Denominador seguinte"
              disabled={denominatorIndex >= DENOMINATORS.length - 1}
              onClick={() => changeDenominator(1)}
            >
              ▼
            </button>
          </div>
        </div>
        <AccentBlocks
          accents={accents}
          onCycle={(index) =>
            setAccents((current) =>
              current.map((accent, i) => (i === index ? cycleAccent(accent) : accent)),
            )
          }
        />
        <p className="met-hint">Toque num bloco para mudar o acento</p>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary sheet-actions-primary" onClick={confirm}>
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
