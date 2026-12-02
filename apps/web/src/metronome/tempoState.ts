/** Origem do BPM (seguir a cifra ou manual) e padrão montado. Puro: sem React e sem Web Audio. */
import {
  type Accent,
  type Denominator,
  DEFAULT_MANUAL_BPM,
  clampBpm,
  type Pattern,
  type Subdivision,
} from './pattern';

export interface TrackInfo {
  songId: string;
  title: string;
  bpm: number;
}

export interface TempoState {
  /** Segue a cifra aberta com BPM (quando houver). */
  follow: boolean;
  track: TrackInfo | null;
  manualBpm: number;
}

export type Shape = Omit<Pattern, 'bpm'>;

export const DEFAULT_SHAPE: Shape = {
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1] as Accent[],
  subdivision: 'quarter' as Subdivision,
};

export function initialTempo(): TempoState {
  return { follow: true, track: null, manualBpm: DEFAULT_MANUAL_BPM };
}

export function activeBpm(s: TempoState): number {
  return s.follow && s.track ? s.track.bpm : s.manualBpm;
}

export function origin(s: TempoState): 'cifra' | 'manual' {
  return s.follow && s.track ? 'cifra' : 'manual';
}

/** A cifra aberta com BPM informa a música. Sem BPM (`null`), quem seguia passa a manual com o último BPM. */
export function withTrack(s: TempoState, track: TrackInfo | null): TempoState {
  if (track) return { ...s, track };
  if (s.track === null || !s.follow) return { ...s, track: null };
  return { follow: false, track: null, manualBpm: s.track.bpm };
}

/** Ajuste manual (roda, teclado, Tap, −1/+1, predefinido): a origem vira manual. */
export function withManualBpm(s: TempoState, bpm: number): TempoState {
  return { ...s, follow: false, manualBpm: clampBpm(bpm) };
}

/** "Usar da cifra": volta a seguir a cifra aberta com BPM. */
export function withFollow(s: TempoState): TempoState {
  return { ...s, follow: true };
}

/** Reset: segue a cifra se houver; senão o padrão manual. */
export function withReset(s: TempoState): TempoState {
  return { ...s, follow: true, manualBpm: DEFAULT_MANUAL_BPM };
}

export interface Started {
  follow: boolean;
  songId: string | null;
  bpm: number;
}

export function startedFrom(s: TempoState): Started {
  return s.follow && s.track
    ? { follow: true, songId: s.track.songId, bpm: s.track.bpm }
    : { follow: false, songId: null, bpm: s.manualBpm };
}

/** Para quando a cifra seguida foi trocada (outra, com ou sem BPM) ou teve o BPM mudado. Manual não para. */
export function leftSong(
  started: Started | null,
  opened: { songId: string; bpm: number | undefined },
): boolean {
  if (!started || !started.follow) return false;
  return opened.songId !== started.songId || opened.bpm !== started.bpm;
}

export function buildPattern(s: TempoState, shape: Shape): Pattern {
  return {
    bpm: activeBpm(s),
    numerator: shape.numerator,
    denominator: shape.denominator as Denominator,
    accents: shape.accents,
    subdivision: shape.subdivision,
  };
}
