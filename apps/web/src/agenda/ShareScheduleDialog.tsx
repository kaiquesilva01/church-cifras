import { useId, useState } from 'react';
import { shareText } from '../setlists/shareText';
import { Dialog } from '../viewer/Dialog';

export interface ShareScheduleDialogProps {
  text: string;
  opener: HTMLElement | null;
  onClose: () => void;
}

/** Prévia do texto da escala, para copiar ou mandar pela folha de compartilhar do aparelho. */
export function ShareScheduleDialog({ text, opener, onClose }: ShareScheduleDialogProps) {
  const titleId = useId();
  const [result, setResult] = useState<'copied' | 'error' | null>(null);

  async function run(action: () => Promise<'copied' | null>) {
    setResult(null);
    try {
      setResult(await action());
    } catch {
      setResult('error');
    }
  }

  return (
    <Dialog titleId={titleId} opener={opener} onClose={onClose}>
      <div className="dialog-head-row">
        <h2 id={titleId} className="dialog-title">
          Compartilhar escala
        </h2>
        <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p className="escala-texto-apoio">Texto pronto para WhatsApp</p>
      <pre className="escala-texto">{text}</pre>
      {result === 'error' && (
        <p role="alert" className="error-box">
          Não foi possível compartilhar. Selecione o texto acima e copie.
        </p>
      )}
      <div className="dialog-actions escala-texto-acoes">
        {typeof navigator.share === 'function' && (
          <button
            type="button"
            className="btn"
            onClick={() =>
              void run(async () => ((await shareText(text)) === 'copied' ? 'copied' : null))
            }
          >
            Enviar
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            void run(async () => {
              await navigator.clipboard.writeText(text);
              return 'copied';
            })
          }
        >
          {result === 'copied' ? 'Texto copiado!' : 'Copiar texto'}
        </button>
      </div>
      <p role="status" className="sr-only">
        {result === 'copied' ? 'Texto copiado.' : ''}
      </p>
    </Dialog>
  );
}
