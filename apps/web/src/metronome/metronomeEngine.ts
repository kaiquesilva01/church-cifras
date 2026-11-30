import { GainSchedule } from '../pad/padGainModel';
import { createBeatScheduler, LOOKAHEAD_SEC, type Beat, type BeatScheduler } from './beats';

/**
 * Motor do clique. Carregado por import dinâmico (chunk próprio), recebe um AudioContext
 * criado dentro do toque. Os tempos vêm do relógio do contexto, não do timer.
 */

export const CLICK = {
  attackSec: 0.002,
  decaySec: 0.03,
  accentHz: 1500,
  beatHz: 1000,
  accentPeak: 0.9,
  beatPeak: 0.6,
};

export const FADE = { inSec: 0.05, outSec: 0.08, volumeSec: 0.03 };
export const TICK_MS = 25;
export const GIVE_UP_MS = 3000;

export interface MetronomeEngine {
  start(bpm: number, startTime: number): void;
  setVolume(volume: number): void;
  stop(): void;
  dispose(): void;
}

export interface MetronomeEngineDeps {
  ctx: AudioContext;
  onGiveUp?: () => void;
}

/** Ganho com automação própria: o valor em qualquer instante sai do modelo, sem `param.value`. */
function trackGain(param: AudioParam, initial: number) {
  const model = new GainSchedule(initial);
  return {
    setValueAtTime(value: number, time: number): void {
      model.setValueAtTime(value, time);
      param.setValueAtTime(value, time);
    },
    linearRampToValueAtTime(value: number, time: number): void {
      model.linearRampToValueAtTime(value, time);
      param.linearRampToValueAtTime(value, time);
    },
    /** Cancela a automação sem salto: fixa o valor atual antes. */
    pin(now: number): number {
      const current = model.valueAt(now);
      model.cancelScheduledValues(now);
      model.setValueAtTime(current, now);
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
      return current;
    },
  };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function createMetronomeEngine({ ctx, onGiveUp }: MetronomeEngineDeps): MetronomeEngine {
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const masterAuto = trackGain(master.gain, 1);

  let volumeSquared = 1;
  let running = false;
  let disposed = false;
  let scheduler: BeatScheduler | null = null;
  let tickTimer: ReturnType<typeof setTimeout> | null = null;
  let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleClick(beat: Beat): void {
    const peak = beat.accent ? CLICK.accentPeak : CLICK.beatPeak;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = beat.accent ? CLICK.accentHz : CLICK.beatHz;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, beat.time);
    env.gain.linearRampToValueAtTime(peak, beat.time + CLICK.attackSec);
    env.gain.linearRampToValueAtTime(0, beat.time + CLICK.attackSec + CLICK.decaySec);
    osc.connect(env);
    env.connect(master);
    osc.start(beat.time);
    osc.stop(beat.time + CLICK.attackSec + CLICK.decaySec + 0.01);
  }

  function tick(): void {
    tickTimer = null;
    if (!running || !scheduler) return;
    const now = ctx.currentTime;
    for (const beat of scheduler.takeUntil(now + LOOKAHEAD_SEC, now)) scheduleClick(beat);
    tickTimer = setTimeout(tick, TICK_MS);
  }

  function clearTimers(): void {
    if (tickTimer !== null) clearTimeout(tickTimer);
    tickTimer = null;
    clearGiveUp();
  }

  function clearGiveUp(): void {
    if (giveUpTimer !== null) clearTimeout(giveUpTimer);
    giveUpTimer = null;
  }

  // Página oculta: timers congelam e o sistema decide o áudio; não conta o tempo de espera.
  const pageHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  function ensureRunning(): void {
    if (ctx.state === 'running') {
      clearGiveUp();
      return;
    }
    if (pageHidden()) return;
    ctx.resume().catch(() => undefined);
    if (giveUpTimer !== null) return;
    giveUpTimer = setTimeout(() => {
      giveUpTimer = null;
      if (!disposed && ctx.state !== 'running') onGiveUp?.();
    }, GIVE_UP_MS);
  }

  function onStateChange(): void {
    if (disposed || !running) return;
    if (ctx.state === 'running') clearGiveUp();
    else ensureRunning();
  }
  ctx.addEventListener('statechange', onStateChange);

  function onVisibilityChange(): void {
    if (disposed || !running) return;
    if (pageHidden()) clearGiveUp();
    else ensureRunning();
  }
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', onVisibilityChange);

  return {
    start(bpm, startTime) {
      if (disposed) return;
      clearTimers();
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.setValueAtTime(0, now);
      masterAuto.linearRampToValueAtTime(volumeSquared, now + FADE.inSec);
      scheduler = createBeatScheduler(startTime, bpm);
      running = true;
      ensureRunning(); // contexto que nasce suspended: resume, e desiste após GIVE_UP_MS
      tick();
    },
    setVolume(volume) {
      volumeSquared = clamp01(volume) ** 2;
      if (!running || disposed) return;
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.linearRampToValueAtTime(volumeSquared, now + FADE.volumeSec);
    },
    stop() {
      if (!running) return;
      running = false;
      clearTimers();
      scheduler = null;
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.linearRampToValueAtTime(0, now + FADE.outSec);
    },
    dispose() {
      if (disposed) return;
      running = false;
      disposed = true;
      clearTimers();
      scheduler = null;
      ctx.removeEventListener('statechange', onStateChange);
      if (typeof document !== 'undefined')
        document.removeEventListener('visibilitychange', onVisibilityChange);
      master.disconnect();
    },
  };
}
