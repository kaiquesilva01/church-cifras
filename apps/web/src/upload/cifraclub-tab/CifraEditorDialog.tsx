import { useId, useState } from 'react';
import { Dialog } from '../../viewer/Dialog';

export interface CifraEditorDialogProps {
  text: string;
  /** Texto do capotraste do cabeçalho; null quando a cifra não tem a linha (sem toggle). */
  capo: string | null;
  keepCapo: boolean;
  capoRemovable: boolean;
  /** Tom das formas (o que está escrito nos acordes). */
  shapeKeyName: string | null;
  /** Tom soante, sem capotraste. */
  realKeyName: string | null;
  onKeepCapo: (keep: boolean) => void;
  /** Troca de capotraste aguardando confirmação (o formulário decide); null quando não há. */
  pendingCapo?: boolean | null;
  onConfirmCapo?: () => void;
  onCancelCapo?: () => void;
  onUse: (text: string) => void;
  onClose: () => void;
  /** Elemento para devolver o foco ao fechar (o botão que abriu a tela cheia). */
  opener?: HTMLElement | null;
}

/** Tela cheia "Editar texto da cifra" (D7, D25): Dialog alto, textarea mono, toggle e texto explicativo. */
export function CifraEditorDialog({
  text,
  capo,
  keepCapo,
  capoRemovable,
  shapeKeyName,
  realKeyName,
  onKeepCapo,
  pendingCapo = null,
  onConfirmCapo,
  onCancelCapo,
  onUse,
  onClose,
  opener,
}: CifraEditorDialogProps) {
  const titleId = useId();
  const descId = useId();
  const [draft, setDraft] = useState(text);
  const [synced, setSynced] = useState(text);

  // Uma troca de capotraste recompõe o texto no formulário: o rascunho acompanha.
  if (text !== synced) {
    setSynced(text);
    setDraft(text);
  }

  const explanation = keepCapo
    ? shapeKeyName
      ? `acordes continuam como no Cifra Club (forma ${shapeKeyName})${realKeyName ? `; remover reescreve para o tom real (${realKeyName})` : ''}.`
      : 'acordes continuam como vieram da página.'
    : realKeyName
      ? `remover reescreve os acordes para o tom real (${realKeyName}); o campo Tom muda.`
      : 'não foi possível calcular o tom real para remover o capotraste.';

  return (
    <Dialog titleId={titleId} onClose={onClose} align="top" opener={opener}>
      <div className="dialog-head">
        <h2 id={titleId}>Editar texto da cifra</h2>
        <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>

      {capo !== null && (
        <>
          <div role="group" aria-label="Capotraste" className="mode">
            <button
              type="button"
              className="btn"
              aria-pressed={keepCapo}
              onClick={() => onKeepCapo(true)}
            >
              Manter
            </button>
            <button
              type="button"
              className="btn"
              aria-pressed={!keepCapo}
              disabled={!capoRemovable}
              onClick={() => onKeepCapo(false)}
            >
              Remover
            </button>
          </div>
          <p id={descId} className="muted">
            <strong>Capotraste: {capo}</strong>, {explanation}
          </p>
          {pendingCapo !== null && onConfirmCapo && onCancelCapo && (
            <div role="status" className="banner banner-warn">
              <p>
                Trocar agora substitui o texto editado por uma nova versão gerada a partir da
                página.
              </p>
              <button type="button" className="btn" onClick={onCancelCapo}>
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" onClick={onConfirmCapo}>
                Trocar mesmo assim
              </button>
            </div>
          )}
        </>
      )}

      <textarea
        aria-label="Texto da cifra"
        className="input input--mono"
        style={{ whiteSpace: 'pre' }}
        wrap="off"
        rows={14}
        value={draft}
        aria-describedby={capo !== null ? descId : undefined}
        onChange={(e) => setDraft(e.target.value)}
      />

      <div className="sticky-bar">
        <button type="button" className="btn btn-primary btn-block" onClick={() => onUse(draft)}>
          Usar este texto
        </button>
      </div>
    </Dialog>
  );
}
