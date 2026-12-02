import { useCallback, useEffect, useRef, useState } from 'react';
import { requestPlaybackAudioSession } from '../audio/playbackSession';
import { useWakeLock } from '../pad/useWakeLock';
import type { Anchor } from './beats';
import type { Timbre } from './clickSpec';
import type { MetronomeEngine, createMetronomeEngine } from './metronomeEngine';
import type { Pattern } from './pattern';

export type MetronomeStatus = 'off' | 'loading' | 'playing' | 'error';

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
  /** Timbre inicial do clique (as preferências o trazem; depois muda por `setTimbre`). */
  timbre: Timbre;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  createContext?: () => AudioContext;
  loadEngine?: () => Promise<{ createMetronomeEngine: typeof createMetronomeEngine }>;
}

export interface UseMetronome {
  status: MetronomeStatus;
  /** Âncora da luz e dos tempos (relógio do AudioContext). `null` quando não toca. */
  anchor: Anchor | null;
  volume: number;
  muted: boolean;
  now: () => number;
  /** Liga com o padrão dado (síncrono até criar o AudioContext) ou para se já toca. */
  toggle: (pattern: Pattern) => void;
  /** Muda o padrão tocando, sem parar. Não faz nada se não toca. */
  update: (pattern: Pattern) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setTimbre: (timbre: Timbre) => void;
  playDetent: () => void;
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
  timbre: initialTimbre,
  storage = defaultStorage(),
  createContext = defaultCreateContext,
  loadEngine = defaultLoadEngine,
}: UseMetronomeOptions): UseMetronome {
  const [status, setStatus] = useState<MetronomeStatus>('off');
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [volume, setVolumeState] = useState(() => readMetronomeVolume(storage));
  const [muted, setMutedState] = useState(false);

  const statusRef = useRef<MetronomeStatus>('off');
  const ctxRef = useRef<AudioContext | null>(null);
  const engineRef = useRef<MetronomeEngine | null>(null);
  const runRef = useRef(0);
  const aliveRef = useRef(true);
  const patternRef = useRef<Pattern | null>(null);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(false);
  const timbreRef = useRef<Timbre>(initialTimbre);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Funções estáveis (useCallback): o provider e os efeitos que dependem delas não rodam a cada render.
  const setPhase = useCallback((next: MetronomeStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  /** Volume que o motor recebe: 0 com mudo, sem apagar o volume salvo. */
  const audibleVolume = useCallback(() => (mutedRef.current ? 0 : volumeRef.current), []);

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
    setAnchor(null);
  }, [release, setPhase]);

  const stop = useCallback(() => {
    runRef.current += 1;
    setAnchor(null);
    setPhase('off');
    const engine = engineRef.current;
    if (!engine) {
      release();
      return;
    }
    engine.stop();
    // Um stop repetido troca a liberação pendente: nunca deixa dois temporizadores para o mesmo motor.
    if (releaseTimerRef.current !== null) clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = setTimeout(release, RELEASE_DELAY_MS);
  }, [release, setPhase]);

  const toggle = useCallback(
    (pattern: Pattern) => {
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
      patternRef.current = pattern;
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
          engine.setVolume(audibleVolume());
          engine.setTimbre(timbreRef.current);
          const at = ctx.currentTime + START_DELAY_SEC;
          const started = engine.start(patternRef.current ?? pattern, at);
          setAnchor(started);
          setPhase('playing');
        })
        .catch(() => {
          if (aliveRef.current && runRef.current === run) fail();
        });
    },
    [audibleVolume, createContext, loadEngine, fail, release, setPhase, stop],
  );

  const update = useCallback((pattern: Pattern) => {
    patternRef.current = pattern;
    if (statusRef.current !== 'playing') return;
    const next = engineRef.current?.update(pattern);
    if (next) setAnchor(next);
  }, []);

  const setVolume = useCallback(
    (next: number) => {
      volumeRef.current = next;
      setVolumeState(next);
      engineRef.current?.setVolume(audibleVolume());
      try {
        storage?.setItem(METRONOME_VOLUME_KEY, String(next));
      } catch {
        // quota or private mode: the volume still applies, it just isn't remembered
      }
    },
    [audibleVolume, storage],
  );

  const setMuted = useCallback(
    (next: boolean) => {
      mutedRef.current = next;
      setMutedState(next);
      engineRef.current?.setVolume(audibleVolume());
    },
    [audibleVolume],
  );

  const setTimbre = useCallback((next: Timbre) => {
    timbreRef.current = next;
    engineRef.current?.setTimbre(next);
  }, []);

  const playDetent = useCallback(() => {
    engineRef.current?.playDetent();
  }, []);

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

  return {
    status,
    anchor,
    volume,
    muted,
    now,
    toggle,
    update,
    setVolume,
    setMuted,
    setTimbre,
    playDetent,
    stop,
  };
}
