import { useContext, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { readDismissRecord, writeDismissRecord } from '../lib/dismissRecord';
import {
  isStandalone,
  localStorageOrUndefined,
  readInstallEnvironment,
} from '../pwa/installPolicy';
import { ConviteCard } from '../ui/ConviteCard';
import { AVISOS_RECORD_KEY, decideAvisosCard, isOfferStatus } from './avisosPolicy';
import { avisosSession, type AvisosSession } from './avisosSession';
import { BELL_PATH } from './bell';
import { usePushAvisos } from './usePushAvisos';
import { PushContext, type PushService } from './types';

export interface AvisosCardProps {
  session?: AvisosSession;
}

/**
 * Convite "Ative os avisos" na aba Músicas. Enquanto não é elegível, não chama `load()`:
 * a elegibilidade é decidida antes de montar `AvisosOffer` (que usa `usePushAvisos`).
 */
export function AvisosCard({ session = avisosSession }: AvisosCardProps) {
  const service = useContext(PushContext);
  const { ministry } = useAuth();
  const [environment] = useState(() => readInstallEnvironment(window));
  const [storage] = useState(() => localStorageOrUndefined(window));
  const [dismissedAt] = useState(() => readDismissRecord(storage, AVISOS_RECORD_KEY).dismissedAt);
  // Relógio lido uma vez por montagem: o cartão é decidido ao abrir a aba, não a cada render.
  const [now] = useState(() => Date.now());
  // Também lida uma vez: o toque em "Ativar" encerra a sessão, e o cartão ainda mostra "Ativando…".
  const [sessionClosed] = useState(() => session.isClosed());
  if (!service) return null;
  const mode = decideAvisosCard({
    canEdit: ministry !== null,
    standalone: isStandalone(environment),
    dismissedAt,
    now,
    sessionClosed,
  });
  if (mode === 'hidden') return null;
  return <AvisosOffer service={service} session={session} storage={storage} />;
}

interface AvisosOfferProps {
  service: PushService;
  session: AvisosSession;
  storage: Pick<Storage, 'setItem'> | undefined;
}

function AvisosOffer({ service, session, storage }: AvisosOfferProps) {
  const [gone, setGone] = useState(false);
  // Tratado na resposta da ativação, e não num efeito: a pessoa pode sair da aba durante
  // "Ativando…" (#275) ou tocar antes de os efeitos do cartão rodarem (#270).
  const { status, enable } = usePushAvisos(service, {
    onEnableSettled: (outcome) => {
      // O cartão já saiu: não há onde mostrar o resultado do aviso de teste.
      if (outcome === 'active') service.sendTest().catch(() => undefined);
    },
  });

  if (gone || !isOfferStatus(status)) return null;
  const busy = status === 'enabling';

  return (
    <ConviteCard
      icon={
        <span className="convite__tile" aria-hidden="true">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={BELL_PATH} />
          </svg>
        </span>
      }
      title="Ative os avisos"
      hint="Repertório novo, lembrete do ensaio e sua escala"
      busy={busy}
      onClose={() => {
        writeDismissRecord(storage, AVISOS_RECORD_KEY, { dismissedAt: Date.now() });
        session.close();
        setGone(true);
      }}
      action={{
        label: busy ? 'Ativando…' : 'Ativar',
        disabled: busy,
        onClick: () => {
          // Sem await antes: o SDK pede a permissão dentro deste toque. O guarda impede o segundo pedido.
          if (status !== 'available') return;
          // Todo desfecho encerra o convite na sessão. Já no toque, para ele não reaparecer se a pessoa
          // sair da aba e voltar antes do fim (#275).
          session.close();
          enable();
        },
      }}
    />
  );
}
