import type { Timbre } from './clickSpec';
import { TIMBRES } from './clickSpec';

export const PREFS_KEY = 'cifras.metronome.prefs.v1';

export interface MetronomePrefs {
  timbre: Timbre;
  /** Clique mecânico da roda giratória. */
  tick: boolean;
  /** "Piscar os blocos na batida". Desligado: nenhuma luz pisca. */
  flash: boolean;
}

export const DEFAULT_PREFS: MetronomePrefs = { timbre: 'wood', tick: true, flash: true };

type Read = Pick<Storage, 'getItem'>;
type Write = Pick<Storage, 'setItem'>;

export function readPrefs(storage: Read | undefined): MetronomePrefs {
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.getItem(PREFS_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_PREFS };
  const p = raw as Record<string, unknown>;
  const timbre = TIMBRES.find((t) => t.id === p.timbre)?.id ?? DEFAULT_PREFS.timbre;
  return {
    timbre,
    tick: typeof p.tick === 'boolean' ? p.tick : DEFAULT_PREFS.tick,
    flash: typeof p.flash === 'boolean' ? p.flash : DEFAULT_PREFS.flash,
  };
}

export function writePrefs(storage: Write | undefined, prefs: MetronomePrefs): void {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // quota or private mode: the choice still applies, it just isn't remembered
  }
}
