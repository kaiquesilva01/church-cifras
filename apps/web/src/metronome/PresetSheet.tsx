import { useId, useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../viewer/ConfirmDialog';
import { useFocusTrap } from '../viewer/useFocusTrap';
import { TrashIcon } from './icons';
import type { Pattern } from './pattern';
import {
  cleanPresetName,
  FACTORY_PRESETS,
  isPresetNameTaken,
  type Preset,
  PRESET_NAME_MAX,
  presetFromPattern,
  suggestPresetName,
} from './presets';

export interface PresetSheetProps {
  open: boolean;
  personal: Preset[];
  pattern: Pattern;
  onSave(preset: Preset): void;
  onDelete(name: string): void;
  onLoad(preset: Preset): void;
  onClose(): void;
}

/** Folha dos presets: de fábrica (sem apagar) e da pessoa (salvar e apagar). Fechada, não renderiza nada. */
export function PresetSheet(props: PresetSheetProps) {
  if (!props.open) return null;
  return <PresetSheetBody {...props} />;
}

function PresetRow({
  preset,
  onLoad,
  onDelete,
}: {
  preset: Preset;
  onLoad(): void;
  onDelete?(): void;
}) {
  return (
    <li className="met-preset-row">
      <div>
        <strong>{preset.name}</strong>
        <span className="met-preset-meta">{`${preset.bpm} BPM · ${preset.numerator}/${preset.denominator}`}</span>
      </div>
      <button type="button" className="btn met-preset-load" onClick={onLoad}>
        Carregar
      </button>
      {onDelete && (
        <button
          type="button"
          className="met-trash"
          aria-label={`Apagar preset ${preset.name}`}
          onClick={onDelete}
        >
          <TrashIcon />
        </button>
      )}
    </li>
  );
}

function PresetSheetBody({
  personal,
  pattern,
  onSave,
  onDelete,
  onLoad,
  onClose,
}: Omit<PresetSheetProps, 'open'>) {
  const titleId = useId();
  const nameId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(() => suggestPresetName([...FACTORY_PRESETS, ...personal]));
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  // Enquanto a confirmação de apagar está aberta, a folha não reage a Esc nem prende o Tab.
  useFocusTrap(rootRef, { onEscape: () => !pendingDelete && onClose(), trap: !pendingDelete });

  const all = [...FACTORY_PRESETS, ...personal];

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = cleanPresetName(name);
    if (clean === '') {
      setError('Digite um nome para o preset.');
      return;
    }
    if (isPresetNameTaken(clean, all)) {
      setError('Já existe um preset com esse nome.');
      return;
    }
    const preset = presetFromPattern(clean, pattern);
    setError(null);
    onSave(preset);
    setName(suggestPresetName([...all, preset]));
  }

  const target = pendingDelete;

  return (
    <>
      <div className="sheet-scrim">
        <div
          ref={rootRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="sheet met-preset-sheet"
        >
          <span className="sheet-handle" aria-hidden="true" />
          <h2 id={titleId} className="sheet-title">
            Presets
          </h2>
          <ul className="met-preset-list">
            {FACTORY_PRESETS.map((preset) => (
              <PresetRow key={`f-${preset.name}`} preset={preset} onLoad={() => onLoad(preset)} />
            ))}
            {personal.map((preset) => (
              <PresetRow
                key={`p-${preset.name}`}
                preset={preset}
                onLoad={() => onLoad(preset)}
                onDelete={() => setPendingDelete(preset.name)}
              />
            ))}
          </ul>
          <form className="met-preset-save" onSubmit={save} noValidate>
            <label htmlFor={nameId}>Nome do preset</label>
            <input
              id={nameId}
              className="input"
              type="text"
              maxLength={PRESET_NAME_MAX}
              value={name}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
            {error && (
              <p role="alert" className="met-error">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary">
              Salvar preset atual
            </button>
          </form>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose}>
              Fechar
            </button>
          </div>
        </div>
      </div>
      {target !== null && (
        <ConfirmDialog
          title="Apagar preset?"
          confirmLabel="Apagar"
          busy={false}
          error={null}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            onDelete(target);
            setPendingDelete(null);
          }}
        >
          {`“${target}” sai deste aparelho.`}
        </ConfirmDialog>
      )}
    </>
  );
}
