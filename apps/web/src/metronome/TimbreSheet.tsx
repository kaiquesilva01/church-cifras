import { useId, useRef } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { TIMBRES } from './clickSpec';
import type { MetronomePrefs } from './prefs';

export interface TimbreSheetProps {
  open: boolean;
  prefs: MetronomePrefs;
  onPrefs(patch: Partial<MetronomePrefs>): void;
  onClose(): void;
}

/** Folha de timbre e tátil. Escolhas valem na hora; "Concluir" só fecha. */
export function TimbreSheet(props: TimbreSheetProps) {
  if (!props.open) return null;
  return <TimbreSheetBody {...props} />;
}

interface SwitchRowProps {
  title: string;
  desc: string;
  checked: boolean;
  onToggle(): void;
}

/** Linha inteira é o interruptor: nome = título; a descrição vai em aria-describedby. */
function SwitchRow({ title, desc, checked, onToggle }: SwitchRowProps) {
  const titleId = useId();
  const descId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="met-switch"
      onClick={onToggle}
    >
      <span className="met-switch-text">
        <span id={titleId} className="met-switch-title">
          {title}
        </span>
        <small id={descId} className="met-switch-desc">
          {desc}
        </small>
      </span>
      <span className="met-switch-track" aria-hidden="true">
        <span className="met-switch-knob" />
      </span>
    </button>
  );
}

function TimbreSheetBody({ prefs, onPrefs, onClose }: Omit<TimbreSheetProps, 'open'>) {
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useFocusTrap(rootRef, { onEscape: onClose });

  return (
    <div className="sheet-scrim">
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet met-timbre-sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Timbre e tátil
        </h2>
        <div role="group" aria-label="Timbres" className="met-options">
          {TIMBRES.map((timbre) => {
            const selected = timbre.id === prefs.timbre;
            return (
              <button
                key={timbre.id}
                type="button"
                aria-pressed={selected}
                className={selected ? 'met-option is-selected' : 'met-option'}
                onClick={() => onPrefs({ timbre: timbre.id })}
              >
                <span>{timbre.name}</span>
                <small>{timbre.desc}</small>
              </button>
            );
          })}
        </div>
        <div className="met-switches">
          <SwitchRow
            title="Clique mecânico na roda"
            desc="Um estalo curto a cada passo do BPM"
            checked={prefs.tick}
            onToggle={() => onPrefs({ tick: !prefs.tick })}
          />
          <SwitchRow
            title="Piscar os blocos na batida"
            desc="Acima de 180 BPM, só o tempo 1 pisca"
            checked={prefs.flash}
            onToggle={() => onPrefs({ flash: !prefs.flash })}
          />
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn btn-primary sheet-actions-primary" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
