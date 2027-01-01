import { requestPlaybackAudioSession } from '../audio/playbackSession';
import { clickSpec } from '../metronome/clickSpec';

const LOOKAHEAD_S = 0.1;
const TICK_MS = 25;
const START_TIMEOUT_MS = 1500;

export interface Click {
  setBpm(bpm: number): void;
  stop(): void;
}

/** Clique da demonstração, em 4/4. Rejeita se o aparelho não liberar o som. */
export async function startClick(bpm: number, onBeat: (beat: number) => void): Promise<Click> {
  requestPlaybackAudioSession(); // no iPhone, toca mesmo no modo silencioso, como no app
  const ctx = new AudioContext();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ctx.resume(),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('audio-blocked')), START_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    void ctx.close().catch(() => undefined);
    throw error;
  } finally {
    clearTimeout(timer);
  }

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
      osc.connect(gain).connect(ctx.destination);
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
      void ctx.close().catch(() => undefined);
    },
  };
}
