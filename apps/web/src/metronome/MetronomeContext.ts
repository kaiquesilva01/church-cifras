import { createContext, useContext } from 'react';
import type { MetronomeStatus } from './useMetronome';

/** Música atual do metrônomo: a última cifra aberta que tem BPM. */
export interface MetronomeTrack {
  songId: string;
  title: string;
  bpm: number;
}

export interface MetronomeContextValue {
  status: MetronomeStatus;
  /** null até a primeira cifra com BPM ser aberta nesta sessão. */
  track: MetronomeTrack | null;
  startTime: number | null;
  volume: number;
  now: () => number;
  /** Liga ou para o metrônomo no BPM da música atual; sem música com BPM, não faz nada. */
  toggle: () => void;
  setVolume: (volume: number) => void;
  /** A cifra aberta com BPM informa a música atual. Não liga nada. */
  setTrack: (track: MetronomeTrack) => void;
  /**
   * Uma cifra foi aberta, com o BPM atual dela (undefined: sem BPM). Se o metrônomo toca outra
   * música (ou a mesma com outro BPM, ou sem BPM), para; na mesma música com o mesmo BPM continua.
   * Se a música atual perdeu o BPM, deixa de ser a música atual.
   */
  openSong: (songId: string, bpm: number | undefined) => void;
}

export const MetronomeContext = createContext<MetronomeContextValue | null>(null);

/** Null fora do provider (como `usePad`). */
export function useMetronomeContext(): MetronomeContextValue | null {
  return useContext(MetronomeContext);
}
