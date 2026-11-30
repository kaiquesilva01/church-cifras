import { useCallback, useRef, useState, type ReactNode } from 'react';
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
 * com ou sem BPM) ou quando a mesma música muda de BPM; ao tocar em Parar; e ao desmontar
 * (sair da conta, fechar o app). Não liga sozinho.
 */
export function MetronomeProvider({ children, ...options }: MetronomeProviderProps) {
  const [track, setTrackState] = useState<MetronomeTrack | null>(null);
  const metronome = useMetronome({ ...options, bpm: track?.bpm ?? 0 });
  const { status, stop, toggle: toggleEngine } = metronome;
  /** Música com a qual o metrônomo foi ligado (songId e BPM). */
  const startedRef = useRef<MetronomeTrack | null>(null);

  /** Para se o metrônomo toca outra música (ou a mesma com outro BPM). */
  const stopIfLeft = useCallback(
    (songId: string, bpm: number | null) => {
      const started = startedRef.current;
      if (!started) return;
      if (songId === started.songId && (bpm === null || bpm === started.bpm)) return;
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

  const openSong = useCallback((songId: string) => stopIfLeft(songId, null), [stopIfLeft]);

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

  const value: MetronomeContextValue = {
    status,
    track,
    startTime: metronome.startTime,
    volume: metronome.volume,
    now: metronome.now,
    toggle,
    setVolume: metronome.setVolume,
    setTrack,
    openSong,
  };

  return <MetronomeContext.Provider value={value}>{children}</MetronomeContext.Provider>;
}
