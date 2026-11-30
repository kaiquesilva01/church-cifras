import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  MetronomeContext,
  type MetronomeContextValue,
  type MetronomeTrack,
} from './MetronomeContext';
import { useMetronome, type UseMetronomeOptions } from './useMetronome';

export type MetronomeProviderProps = Omit<UseMetronomeOptions, 'bpm'> & {
  children: ReactNode;
};

/**
 * Metrônomo no nível do app (como o PadProvider): sobrevive às trocas de tela. Segue o BPM da
 * música atual, a última cifra aberta que tem BPM. Para ao abrir outra cifra (songId diferente,
 * com ou sem BPM), quando a mesma música muda de BPM ou perde o BPM (e então deixa de ser a
 * música atual); ao tocar em Parar; e ao desmontar (sair da conta, fechar o app). Não liga sozinho.
 */
export function MetronomeProvider({ children, ...options }: MetronomeProviderProps) {
  const [track, setTrackState] = useState<MetronomeTrack | null>(null);
  const metronome = useMetronome({ ...options, bpm: track?.bpm ?? 0 });
  const { status, stop, toggle: toggleEngine, setVolume, now, startTime, volume } = metronome;
  /** Música com a qual o metrônomo foi ligado (songId e BPM). */
  const startedRef = useRef<MetronomeTrack | null>(null);

  // Erro: o metrônomo já não toca a música; sem isto, a próxima troca de cifra chamaria stop() e
  // apagaria a mensagem de erro (que é o que o membro vê para tentar de novo).
  useEffect(() => {
    if (status === 'error') startedRef.current = null;
  }, [status]);

  /** Para se o metrônomo toca outra música (ou a mesma com outro BPM). `bpm` undefined: sem BPM. */
  const stopIfLeft = useCallback(
    (songId: string, bpm: number | undefined) => {
      const started = startedRef.current;
      if (!started) return;
      if (songId === started.songId && bpm === started.bpm) return;
      startedRef.current = null;
      stop();
    },
    [stop],
  );

  const setTrack = useCallback(
    (next: MetronomeTrack) => {
      setTrackState((prev) =>
        prev && prev.songId === next.songId && prev.bpm === next.bpm && prev.title === next.title
          ? prev
          : next,
      );
      stopIfLeft(next.songId, next.bpm);
    },
    [stopIfLeft],
  );

  const openSong = useCallback(
    (songId: string, bpm: number | undefined) => {
      stopIfLeft(songId, bpm);
      // A música atual perdeu o BPM: deixa de ser a atual (a Banda pede "Abra uma cifra com BPM").
      if (bpm === undefined) setTrackState((prev) => (prev?.songId === songId ? null : prev));
    },
    [stopIfLeft],
  );

  const toggle = useCallback(() => {
    if (status === 'playing' || status === 'loading') {
      startedRef.current = null;
      toggleEngine();
      return;
    }
    if (!track) return;
    startedRef.current = track;
    toggleEngine();
  }, [status, track, toggleEngine]);

  const value = useMemo<MetronomeContextValue>(
    () => ({
      status,
      track,
      startTime,
      volume,
      now,
      toggle,
      setVolume,
      setTrack,
      openSong,
    }),
    [status, track, startTime, volume, now, toggle, setVolume, setTrack, openSong],
  );

  return <MetronomeContext.Provider value={value}>{children}</MetronomeContext.Provider>;
}
