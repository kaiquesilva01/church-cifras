import { StepFrame, type StepFrameProps } from './StepFrame';
import { useAlive } from './useAlive';
import type { NoticeOfferState } from './useNoticeOffer';

type Frame = Pick<StepFrameProps, 'progress' | 'onBack' | 'onSkipAll'>;

/** "Fique sabendo": ativar os avisos ou pôr o app na tela inicial, conforme o aparelho. */
export function NoticesStep({
  notice,
  frame,
  onNext,
}: {
  notice: NoticeOfferState;
  frame: Frame;
  onNext: () => void;
}) {
  const { offer, pushStatus } = notice;
  const active = offer === 'push' && pushStatus === 'active';
  const enabling = pushStatus === 'enabling';
  const blocked = pushStatus === 'blocked';
  const installing = offer === 'install' || offer === 'install-ios';

  const alive = useAlive();
  const install = async () => {
    await notice.install();
    if (alive.current) onNext();
  };

  const later = () => {
    notice.dismiss();
    onNext();
  };

  return (
    <StepFrame
      {...frame}
      title={installing ? 'Tenha o app à mão' : 'Fique sabendo'}
      text={
        installing
          ? 'Com o app na tela inicial, você abre a escala e as cifras com um toque.'
          : 'Avisamos quando você for escalado, sair um repertório novo e o ensaio estiver perto.'
      }
      actions={
        <>
          {active ? (
            // O botão em foco acabou de sair: o foco segue para este, não para o começo da página.
            <button type="button" className="btn btn-primary" autoFocus onClick={onNext}>
              Continuar
            </button>
          ) : (
            <>
              {offer === 'push' && !blocked && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={enabling}
                  aria-busy={enabling}
                  onClick={notice.enable}
                >
                  {enabling
                    ? 'Ativando…'
                    : pushStatus === 'error'
                      ? 'Tentar de novo'
                      : 'Ativar avisos'}
                </button>
              )}
              {offer === 'install' && (
                <button type="button" className="btn btn-primary" onClick={() => void install()}>
                  Adicionar à tela inicial
                </button>
              )}
              <button type="button" className="onb-link" onClick={later}>
                {offer === 'install-ios' || blocked ? 'Continuar' : 'Agora não'}
              </button>
            </>
          )}
        </>
      }
    >
      <div role="status">
        {offer === 'checking' && <p className="muted">Carregando…</p>}
        {active && <p className="onb-ok">✓ Avisos ativados</p>}
      </div>
      {offer === 'push' && pushStatus === 'error' && (
        <p role="alert" className="error-box">
          Não foi possível ativar os avisos.
        </p>
      )}
      {offer === 'push' && blocked && (
        <p role="alert" className="onb-note">
          Os avisos estão bloqueados neste aparelho. Libere as notificações deste site nas
          configurações do navegador e depois ative em Mais.
        </p>
      )}
      {offer === 'install-ios' && (
        <ol className="onb-note onb-steps">
          <li>Toque em Compartilhar, na barra do Safari.</li>
          <li>Escolha Adicionar à Tela de Início.</li>
          <li>Abra o app por lá para ativar os avisos.</li>
        </ol>
      )}
    </StepFrame>
  );
}
