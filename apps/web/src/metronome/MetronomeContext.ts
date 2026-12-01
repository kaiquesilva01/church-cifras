import { createContext, useContext } from 'react';
import type { Anchor } from './beats';
import type { Denominator, Pattern, Subdivision, Accent } from './pattern';
import type { MetronomePrefs } from './prefs';
import type { Preset } from './presets';
import type { MetronomeStatus } from './useMetronome';
import type { TrackInfo } from './tempoState';

export type { TrackInfo } from './tempoState';
/** Compatibilidade com a #160 (mesmo tipo). */
export type MetronomeTrack = TrackInfo;

export interface MetronomeContextValue {
  status: MetronomeStatus;
  anchor: Anchor | null;
  pattern: Pattern;
  origin: 'cifra' | 'manual';
  track: TrackInfo | null;
  /** Música cuja cifra ligou o clique (luz da cifra). `null` se ligado pela Banda ou parado. */
  playingSongId: string | null;
  manualBpm: number;
  volume: number;
  muted: boolean;
  prefs: MetronomePrefs;
  now: () => number;
  /** Liga/para com o padrão atual (Banda). */
  toggle: () => void;
  /** Cifra: segue a cifra e liga/para. */
  toggleFromSong: (track: TrackInfo) => void;
  /** Cifra aberta: informa a música atual (não liga). */
  setTrack: (track: TrackInfo) => void;
  /** Cifra aberta com BPM (`undefined`: sem BPM). Para se o clique segue outra música. */
  openSong: (songId: string, bpm: number | undefined) => void;
  setBpm: (bpm: number) => void;
  /** Volta ao BPM da cifra atual (modo "Da cifra") e segue a música. */
  followTrack: () => void;
  setNumerator: (numerator: number) => void;
  setDenominator: (denominator: Denominator) => void;
  /** Compasso inteiro de uma vez (folha do compasso): numerador, denominador e blocos. */
  setMeter: (numerator: number, denominator: Denominator, accents: readonly Accent[]) => void;
  cycleAccent: (index: number) => void;
  setSubdivision: (subdivision: Subdivision) => void;
  applyPreset: (preset: Preset) => void;
  reset: () => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPrefs: (patch: Partial<MetronomePrefs>) => void;
  playDetent: () => void;
  /** Blocos de acento do padrão atual (para o painel e as folhas). */
  accents: readonly Accent[];
}

export const MetronomeContext = createContext<MetronomeContextValue | null>(null);

/** Null fora do provider (como `usePad`). */
export function useMetronomeContext(): MetronomeContextValue | null {
  return useContext(MetronomeContext);
}
