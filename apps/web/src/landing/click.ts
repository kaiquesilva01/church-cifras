import { clickSpec } from '../metronome/clickSpec';
import type { Sound } from './sound';

const LOOKAHEAD_S = 0.1;
const TICK_MS = 25;

export interface Click {
  setBpm(bpm: number): void;
  stop(): void;
}

/** Clique da demonstração, em 4/4. Rejeita se o aparelho não liberar o som. */
export async function startClick(
  sound: Sound,
  bpm: number,
  onBeat: (beat: number) => void,
): Promise<Click> {
  const ctx = await sound.start();
  const out = ctx.createGain(); // desligar esta saída cala também o clique já agendado
  out.connect(ctx.destination);
  const lights = new Set<ReturnType<typeof setTimeout>>();
  let beat = 0;
  let next = ctx.currentTime + 0.05;

  const schedule = (): void => {
    while (next < ctx.currentTime + LOOKAHEAD_S) {
      const spec = clickSpec('wood', beat === 0 ? 3 : 1, false);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = spec.wave;
      osc.frequency.value = spec.freq;
      gain.gain.setValueAtTime(spec.peak, next);
      gain.gain.exponentialRampToValueAtTime(0.001, next + spec.decay);
      osc.connect(gain).connect(out);
      osc.start(next);
      osc.stop(next + spec.decay);

      const current = beat;
      const light = setTimeout(
        () => {
          lights.delete(light);
          onBeat(current);
        },
        Math.max(0, (next - ctx.currentTime) * 1000),
      );
      lights.add(light);
      beat = (beat + 1) % 4;
      next += 60 / bpm;
    }
  };
  schedule();
  const loop = setInterval(schedule, TICK_MS);

  return {
    setBpm(value) {
      bpm = value;
    },
    stop() {
      clearInterval(loop);
      lights.forEach(clearTimeout);
      out.disconnect();
    },
  };
}
