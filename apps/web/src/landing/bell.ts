import type { Sound } from './sound';

/** Sino do aviso, sintetizado: duas notas curtas, sem arquivo de áudio nem som de terceiros. */
const NOTES = [
  { at: 0, hz: 1318.5 },
  { at: 0.14, hz: 1760 },
];
const PARTIALS = [
  { ratio: 1, peak: 0.22, decay: 1.1 },
  { ratio: 2.76, peak: 0.07, decay: 0.45 },
  { ratio: 5.4, peak: 0.03, decay: 0.2 },
];

export interface Bell {
  /** Chame dentro de um toque: o navegador só libera som depois de uma ação da pessoa. */
  unlock(): Promise<boolean>;
  /** Toca se o som já foi liberado; senão, fica em silêncio. */
  ring(): void;
}

export function createBell(sound: Sound): Bell {
  return {
    async unlock() {
      try {
        const ctx = sound.open(false);
        if (ctx.state !== 'running') await ctx.resume();
        return sound.live() !== null;
      } catch {
        return false;
      }
    },
    ring() {
      const ctx = sound.live();
      if (!ctx) return;
      for (const note of NOTES) {
        for (const partial of PARTIALS) {
          const start = ctx.currentTime + 0.01 + note.at;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = note.hz * partial.ratio;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(partial.peak, start + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + partial.decay);
          osc.connect(gain).connect(ctx.destination);
          osc.start(start);
          osc.stop(start + partial.decay);
        }
      }
    },
  };
}
