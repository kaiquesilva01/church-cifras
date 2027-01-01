import { useState } from 'react';
import { isDismissedAt, readDismissRecord, writeDismissRecord } from '../lib/dismissRecord';
import { AVISOS_RECORD_KEY } from '../push/avisosPolicy';
import { avisosSession } from '../push/avisosSession';
import type { AvisosView } from '../push/usePushAvisos';
import type { AvisosStatus } from '../push/types';
import { localStorageOrUndefined } from '../pwa/installPolicy';
import { useInstallPrompt } from '../pwa/useInstallPrompt';

export type NoticeOffer = 'checking' | 'push' | 'install' | 'install-ios' | 'none';

export interface NoticeOfferState {
  offer: NoticeOffer;
  pushStatus: AvisosStatus;
  enable(): void;
  install(): Promise<void>;
  /** "Agora não": vale também para o convite da aba Músicas, por 30 dias. */
  dismiss(): void;
}

/** O que oferecer neste aparelho: avisos, se dá para ativar; senão, instalar; senão, nada. */
export function useNoticeOffer(push: AvisosView | null): NoticeOfferState {
  const install = useInstallPrompt();
  const [storage] = useState(() => localStorageOrUndefined(window));
  const [refused] = useState(() =>
    isDismissedAt(readDismissRecord(storage, AVISOS_RECORD_KEY).dismissedAt, Date.now()),
  );
  // Depois do toque em Ativar o passo fica, para mostrar o resultado.
  const [tried, setTried] = useState(false);
  // Com o diálogo do navegador aberto o convite já foi usado, mas o passo ainda não acabou.
  const [installing, setInstalling] = useState(false);
  const pushStatus = push?.status ?? 'unsupported';

  let offer: NoticeOffer;
  if (tried || (!refused && (pushStatus === 'available' || pushStatus === 'blocked'))) {
    offer = 'push';
  } else if (installing) offer = 'install';
  else if (pushStatus === 'checking') offer = 'checking';
  else if (install.card === 'prompt') offer = 'install';
  else if (install.card === 'ios') offer = 'install-ios';
  else offer = 'none';

  return {
    offer,
    pushStatus,
    enable: () => {
      setTried(true);
      // O convite da aba Músicas não repete o pedido nesta sessão.
      avisosSession.close();
      // Sem await antes: o navegador só pede a permissão dentro do toque.
      push?.enable();
    },
    install: async () => {
      setInstalling(true);
      await install.install();
      setInstalling(false);
    },
    dismiss: () => {
      if (offer === 'install' || offer === 'install-ios') install.dismiss();
      if (offer === 'push' && pushStatus !== 'active') {
        writeDismissRecord(storage, AVISOS_RECORD_KEY, { dismissedAt: Date.now() });
        avisosSession.close();
      }
    },
  };
}
