import { KEY_OPTIONS } from '@cifras/chords/src/keys';
import { requestPlaybackAudioSession } from '../audio/playbackSession';
import clipUrl from './audio/pad-demo.m4a?url';

/** O trecho é um só, gravado em F#, no meio da escala: cada tom muda no máximo 6 semitons. */
const CLIP_KEY = 'F#';
/** Duração exata do laço: 6 compassos a 70 BPM. O arquivo tem 0,25 s de sobra em cada ponta. */
export const LOOP_S = (6 * 240) / 70;
const SPARE_S = 0.25;
const FADE_IN_S = 0.4;
const FADE_OUT_S = 1.2;
const START_TIMEOUT_MS = 8000;

export const rateFor = (key: string): number => {
  const keys: readonly string[] = KEY_OPTIONS.major;
  return 2 ** ((keys.indexOf(key) - keys.indexOf(CLIP_KEY)) / 12);
};

/** Ponto, dentro da sobra, em que o fim do laço mais se parece com o começo: a volta não estala. */
export function loopStart(channels: readonly Float32Array[], sampleRate: number): number {
  const loop = Math.round(LOOP_S * sampleRate);
  const last = Math.min(Math.floor(SPARE_S * 2 * sampleRate), channels[0]!.length - loop - 4);
  let best = Math.round(SPARE_S * sampleRate);
  let least = Infinity;
  for (let i = 4; i < last; i += 1) {
    let jump = 0;
    for (const data of channels) {
      for (let k = -4; k < 4; k += 1) {
        jump = Math.max(jump, Math.abs(data[i + loop + k]! - data[i + k]!));
      }
    }
    if (jump < least) {
      least = jump;
      best = i;
    }
  }
  return best / sampleRate;
}

export interface PadPlayer {
  /** Toca no tom; se outro já soa, faz a transição. Chame dentro de um toque. Rejeita se não der. */
  play(key: string): Promise<void>;
  stop(): void;
}

/** Pad da demonstração. Só baixa o trecho no primeiro toque. */
export function createPad(): PadPlayer {
  let ctx: AudioContext | null = null;
  let clip: Promise<{ buffer: AudioBuffer; start: number }> | null = null;
  let voice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let attempt = 0;

  const load = (audio: AudioContext) =>
    (clip ??= (async () => {
      const response = await fetch(clipUrl);
      if (!response.ok) throw new Error('pad-unavailable');
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
        buffer.getChannelData(i),
      );
      return { buffer, start: loopStart(channels, buffer.sampleRate) };
    })().catch((error: unknown) => {
      clip = null; // deixa tentar de novo
      throw error;
    }));

  const release = (): void => {
    if (!voice || !ctx) return;
    const { source, gain } = voice;
    voice = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, FADE_OUT_S / 4);
    source.stop(ctx.currentTime + FADE_OUT_S * 1.5);
  };

  return {
    async play(key) {
      const mine = ++attempt;
      requestPlaybackAudioSession(); // no iPhone, toca mesmo no modo silencioso, como no app
      const audio = (ctx ??= new AudioContext());
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ready = await Promise.race([
        Promise.all([load(audio), audio.resume()]).then(([loaded]) => loaded),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('pad-timeout')), START_TIMEOUT_MS);
        }),
      ])
        .catch((error: unknown) => {
          if (mine === attempt) throw error;
          return null; // outro toque já tomou o lugar deste: a falha antiga não interessa
        })
        .finally(() => clearTimeout(timer));
      if (!ready || mine !== attempt) return;
      const { buffer, start } = ready;
      release();
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rateFor(key);
      source.loop = true;
      source.loopStart = start;
      source.loopEnd = start + LOOP_S;
      gain.gain.setValueAtTime(0, audio.currentTime);
      gain.gain.setTargetAtTime(1, audio.currentTime, FADE_IN_S / 3);
      source.connect(gain).connect(audio.destination);
      source.start(0, start);
      voice = { source, gain };
    },
    stop() {
      attempt += 1;
      release();
    },
  };
}
