import { useEffect, useRef, useState } from 'react';
import { avisosSession } from './avisosSession';
import type { AvisosStatus, PushService, TestStatus } from './types';

export interface AvisosView {
  status: AvisosStatus;
  test: TestStatus;
  enable(): void;
  disable(): void;
  sendTest(): void;
  /** Relê o estado da linha. Nunca chama `enable`: a permissão pede no próximo toque. */
  retry(): void;
}

export interface PushAvisosOptions {
  /** Desfecho de `enable`. Chega mesmo se a tela já saiu: a ativação não para no meio (#275). */
  onEnableSettled?: (outcome: AvisosStatus) => void;
}

export function usePushAvisos(
  service: PushService,
  { onEnableSettled }: PushAvisosOptions = {},
): AvisosView {
  const [status, setStatus] = useState<AvisosStatus>('checking');
  const [test, setTest] = useState<TestStatus>('idle');
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    service
      .load()
      .then((next) => {
        if (alive) setStatus(next);
      })
      .catch(() => {
        if (alive) setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, [service]);

  // `work()` roda na mesma chamada do clique: o toque em Ativar chega ao SDK sem await antes.
  const run = (
    pending: AvisosStatus,
    work: () => Promise<AvisosStatus>,
    onSettled?: (outcome: AvisosStatus) => void,
  ) => {
    setStatus(pending);
    const settle = (outcome: AvisosStatus) => {
      setStatus(outcome);
      onSettled?.(outcome);
    };
    work().then(settle, () => settle('error'));
  };

  return {
    status,
    test,
    enable: () => {
      setTest('idle');
      run('enabling', () => service.enable(), onEnableSettled);
    },
    disable: () => {
      setTest('idle');
      // Desativar é "agora não" nesta sessão: o convite da Músicas não volta até a próxima carga.
      avisosSession.close();
      run('disabling', () => service.disable());
    },
    sendTest: () => {
      setTest('sending');
      service
        .sendTest()
        .then(async (result) => {
          setTest(result);
          if (result !== 'failed') return;
          // Falhou: o servidor pode ter apagado o aparelho; relê o estado da linha.
          // Só aplica se a linha ainda está 'active' (outra ação pode ter mudado o estado).
          try {
            const next = await service.load();
            setStatus((prev) => (prev === 'active' ? next : prev));
          } catch {
            // Falha ao reler: mantém o estado atual e o resultado 'failed'.
          }
        })
        .catch(() => setTest('failed'));
    },
    retry: () => {
      setStatus('checking');
      service.load().then(
        (next) => {
          if (mounted.current) setStatus(next);
        },
        () => {
          if (mounted.current) setStatus('error');
        },
      );
    },
  };
}
