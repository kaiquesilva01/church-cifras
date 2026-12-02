export type BandaTab = 'pad' | 'metronomo';

export const BANDA_TAB_KEY = 'cifras.banda.aba.v1';

type Read = Pick<Storage, 'getItem'>;
type Write = Pick<Storage, 'setItem'>;

export function readStoredTab(storage: Read | undefined): BandaTab | null {
  try {
    const raw = storage?.getItem(BANDA_TAB_KEY);
    return raw === 'pad' || raw === 'metronomo' ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredTab(storage: Write | undefined, tab: BandaTab): void {
  try {
    storage?.setItem(BANDA_TAB_KEY, tab);
  } catch {
    // storage blocked: the tab opens on Pad next time
  }
}

/**
 * Aba inicial: a que toca; com as duas tocando, Metrônomo; com nenhuma, a última usada; na
 * primeira vez, Pad.
 */
export function initialBandaTab(input: {
  padPlaying: boolean;
  metronomePlaying: boolean;
  stored: BandaTab | null;
}): BandaTab {
  if (input.padPlaying && input.metronomePlaying) return 'metronomo';
  if (input.padPlaying !== input.metronomePlaying) return input.padPlaying ? 'pad' : 'metronomo';
  return input.stored ?? 'pad';
}
