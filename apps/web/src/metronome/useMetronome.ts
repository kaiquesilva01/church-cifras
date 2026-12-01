import { useCallback, useEffect, useRef, useState } from 'react';
import { requestPlaybackAudioSession } from '../audio/playbackSession';
import { useWakeLock } from '../pad/useWakeLock';
import type { MetronomeEngine, createMetronomeEngine } from './metronomeEngine';
import type { Pattern } from './pattern';

export type MetronomeStatus = 'off' | 'loading' | 'playing' | 'error';

/**
 * Padrão 4/4 de semínimas com acento no tempo 1, só a partir do BPM. Ponte até o `toggle` receber o
 * padrão completo (G4); a UI do padrão ainda não existe.
 */
export function patternForBpm(bpm: number): Pattern {
  return { bpm, numerator: 4, denominator: 4, accents: [3, 1, 1, 1], subdivision: 'quarter' };
}

export const METRONOME_VOLUME_KEY = 'cifras.metronome.volume';
export const START_DELAY_SEC = 0.05;
export const METRONOME_ERROR = 'Não foi possível ligar o metrônomo. Toque de novo.';
const DEFAULT_VOLUME = 0.6;
/** Tempo da rampa de saída do motor (FADE.outSec) somado a uma folga. */
const RELEASE_DELAY_MS = 200;

type VolumeStorage = Pick<Storage, 'getItem'>;

export function readMetronomeVolume(storage: VolumeStorage | undefined): number {
  const raw = storage?.getItem(METRONOME_VOLUME_KEY) ?? null;
  if (raw === null || raw.trim() === '') return DEFAULT_VOLUME;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : DEFAULT_VOLUME;
}

export interface UseMetronomeOptions {
  bpm: number;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  createContext?: () => AudioContext;
  loadEngine?: () => Promise<{ createMetronomeEngine: typeof createMetronomeEngine }>;
}

export interface UseMetronome {
  status: MetronomeStatus;
  startTime: number | null;
  volume: number;
  now: () => number;
  toggle: () => void;
  setVolume: (volume: number) => void;
  /** Para com a rampa de saída (sem estalo), libera o motor; no-op se já está parado. */
  stop: () => void;
}

const defaultCreateContext = () => new AudioContext({ latencyHint: 'interactive' });

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined; // storage blocked: the volume just isn't remembered
  }
}
const defaultLoadEngine = () => import('./metronomeEngine');

export function useMetronome({
  bpm,
  storage = defaultStorage(),
  createContext = defaultCreateContext,
  loadEngine = defaultLoadEngine,
}: UseMetronomeOptions): UseMetronome {
  const [status, setStatus] = useState<MetronomeStatus>('off');
  const [startTime, setStartTime] = useState<number | null>(null);
  const [volume, setVolumeState] = useState(() => readMetronomeVolume(storage));

  const statusRef = useRef<MetronomeStatus>('off');
  const ctxRef = useRef<AudioContext | null>(null);
  const engineRef = useRef<MetronomeEngine | null>(null);
  const runRef = useRef(0);
  const aliveRef = useRef(true);
  const bpmRef = useRef(bpm);
  const volumeRef = useRef(volume);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  // Funções estáveis (useCallback): o provider e os efeitos que dependem delas não rodam a cada render.
  const setPhase = useCallback((next: MetronomeStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  /** Libera o motor e o contexto e invalida qualquer carregamento em curso. */
  const release = useCallback(() => {
    if (releaseTimerRef.current !== null) clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = null;
    runRef.current += 1;
    engineRef.current?.dispose();
    engineRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx) {
      try {
        ctx.close().catch(() => undefined);
      } catch {
        // already closed
      }
    }
  }, []);

  const fail = useCallback(() => {
    release();
    setPhase('error');
    setStartTime(null);
  }, [release, setPhase]);

  const stop = useCallback(() => {
    runRef.current += 1;
    setStartTime(null);
    setPhase('off');
    const engine = engineRef.current;
    if (!engine) {
      release();
      return;
    }
    engine.stop();
    releaseTimerRef.current = setTimeout(release, RELEASE_DELAY_MS);
  }, [release, setPhase]);

  const toggle = useCallback(() => {
    if (statusRef.current === 'playing' || statusRef.current === 'loading') {
      stop();
      return;
    }
    // Tudo aqui roda dentro do toque: o contexto precisa nascer no gesto do usuário.
    release();
    requestPlaybackAudioSession();
    const run = runRef.current;
    let ctx: AudioContext;
    try {
      ctx = createContext();
    } catch {
      fail();
      return;
    }
    ctxRef.current = ctx;
    void ctx.resume().catch(() => undefined);
    setPhase('loading');

    loadEngine()
      .then(({ createMetronomeEngine: create }) => {
        if (!aliveRef.current || runRef.current !== run) return;
        const engine = create({
          ctx,
          onGiveUp: () => {
            if (runRef.current === run) fail();
          },
        });
        engineRef.current = engine;
        engine.setVolume(volumeRef.current);
        const at = ctx.currentTime + START_DELAY_SEC;
        engine.start(patternForBpm(bpmRef.current), at);
        setStartTime(at);
        setPhase('playing');
      })
      .catch(() => {
        if (aliveRef.current && runRef.current === run) fail();
      });
  }, [createContext, loadEngine, fail, release, setPhase, stop]);

  const setVolume = useCallback(
    (next: number) => {
      volumeRef.current = next;
      setVolumeState(next);
      engineRef.current?.setVolume(next);
      try {
        storage?.setItem(METRONOME_VOLUME_KEY, String(next));
      } catch {
        // quota or private mode: the volume still applies, it just isn't remembered
      }
    },
    [storage],
  );

  const now = useCallback(() => ctxRef.current?.currentTime ?? 0, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      release();
    };
    // release é estável (só toca refs): o efeito roda uma vez.
  }, [release]);

  useWakeLock(status === 'playing');

  return { status, startTime, volume, now, toggle, setVolume, stop };
}
