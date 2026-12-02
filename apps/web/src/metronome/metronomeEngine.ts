import { GainSchedule } from '../pad/padGainModel';
import { type ClickSpec, clickSpec, DETENT, type Timbre } from './clickSpec';
import {
  type Anchor,
  createBeatScheduler,
  LOOKAHEAD_SEC,
  type TempoScheduler,
  type Tempo,
  tempoPeriod,
} from './beats';
import { type Pattern, subdivisionSteps } from './pattern';

/**
 * Motor do clique. Carregado por import dinâmico (chunk próprio), recebe um AudioContext
 * criado dentro do toque. Os tempos vêm do relógio do contexto, não do timer.
 */

export const FADE = { inSec: 0.05, outSec: 0.08, volumeSec: 0.03 };
export const TICK_MS = 25;
export const GIVE_UP_MS = 3000;

export interface MetronomeEngine {
  start(pattern: Pattern, startTime: number): Anchor;
  /** Muda o padrão ao vivo. Devolve a âncora nova; `null` se não está tocando. */
  update(pattern: Pattern): Anchor | null;
  setVolume(volume: number): void;
  setTimbre(timbre: Timbre): void;
  playDetent(): void;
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
  let timbre: Timbre = 'wood';
  let running = false;
  let disposed = false;
  let scheduler: TempoScheduler | null = null;
  let tickTimer: ReturnType<typeof setTimeout> | null = null;
  let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

  /** Um clique: onda do timbre, ataque de 2 ms e queda até `decay`, com a frequência descendo. */
  function click(time: number, spec: ClickSpec): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(spec.freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, spec.freq * 0.42), time + spec.decay);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(spec.peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + spec.decay);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + spec.decay + 0.006);
  }

  function scheduleTempo(tempo: Tempo, pattern: Pattern): void {
    const period = tempoPeriod(pattern.bpm, pattern.denominator);
    for (const step of subdivisionSteps(pattern.subdivision)) {
      const time = tempo.time + step.offset * period;
      if (!step.main) click(time, clickSpec(timbre, tempo.accent, true));
      else if (tempo.accent !== 0) click(time, clickSpec(timbre, tempo.accent, false));
    }
  }

  function tick(): void {
    tickTimer = null;
    if (!running || !scheduler) return;
    const now = ctx.currentTime;
    const pattern = scheduler.anchor().pattern;
    for (const tempo of scheduler.takeUntil(now + LOOKAHEAD_SEC, now))
      scheduleTempo(tempo, pattern);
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
    start(pattern, startTime) {
      if (disposed) return { start: startTime, pattern };
      clearTimers();
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.setValueAtTime(0, now);
      masterAuto.linearRampToValueAtTime(volumeSquared, now + FADE.inSec);
      scheduler = createBeatScheduler(startTime, pattern);
      running = true;
      ensureRunning(); // contexto que nasce suspended: resume, e desiste após GIVE_UP_MS
      tick();
      return scheduler.anchor();
    },
    update(pattern) {
      if (!scheduler || !running || disposed) return null;
      return scheduler.retime(pattern);
    },
    setTimbre(next) {
      timbre = next;
    },
    playDetent() {
      if (!running || disposed) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = DETENT.wave;
      osc.frequency.setValueAtTime(DETENT.fromHz, now);
      osc.frequency.exponentialRampToValueAtTime(DETENT.toHz, now + DETENT.decaySec);
      gain.gain.setValueAtTime(DETENT.peak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + DETENT.decaySec);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + DETENT.decaySec + 0.001);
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
