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
            {numerator > NUMERATOR_MIN ? (
              <button
                type="button"
                className="met-drum-prev"
                aria-label="Menos tempos"
                onClick={() => changeNumerator(numerator - 1)}
              >
                {numerator - 1}
              </button>
            ) : (
              <span className="met-drum-gap" aria-hidden="true" />
            )}
            <output className="met-drum-value" aria-label="Numerador">
              {numerator}
            </output>
            {numerator < NUMERATOR_MAX ? (
              <button
                type="button"
                className="met-drum-next"
                aria-label="Mais tempos"
                onClick={() => changeNumerator(numerator + 1)}
              >
                {numerator + 1}
              </button>
            ) : (
              <span className="met-drum-gap" aria-hidden="true" />
            )}
          </div>
          <div className="met-drum-col">
            {denominatorIndex > 0 ? (
              <button
                type="button"
                className="met-drum-prev"
                aria-label="Denominador anterior"
                onClick={() => changeDenominator(-1)}
              >
                {DENOMINATORS[denominatorIndex - 1]}
              </button>
            ) : (
              <span className="met-drum-gap" aria-hidden="true" />
            )}
            <output className="met-drum-value" aria-label="Denominador">
              {denominator}
            </output>
            {denominatorIndex < DENOMINATORS.length - 1 ? (
              <button
                type="button"
                className="met-drum-next"
                aria-label="Denominador seguinte"
                onClick={() => changeDenominator(1)}
              >
                {DENOMINATORS[denominatorIndex + 1]}
              </button>
            ) : (
              <span className="met-drum-gap" aria-hidden="true" />
            )}
          </div>
        </div>
        <div className="met-accent">
          <p className="met-accent-label">ACENTO DE CADA TEMPO</p>
          <AccentBlocks
            accents={accents}
            onCycle={(index) =>
              setAccents((current) =>
                current.map((accent, i) => (i === index ? cycleAccent(accent) : accent)),
              )
            }
          />
          <p className="met-hint">Toque num bloco para mudar o acento</p>
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary sheet-actions-primary" onClick={confirm}>
            Aplicar
          </button>
        </div>
      </div>
    </div>
  );
}
