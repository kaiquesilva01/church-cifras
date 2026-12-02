import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { localStorageOrUndefined } from '../pwa/installPolicy';
import { MetronomeContext, type MetronomeContextValue } from './MetronomeContext';
import {
  type Accent,
  type Denominator,
  cycleAccent as nextAccent,
  type Pattern,
  resizeAccents,
  type Subdivision,
  toAccent,
} from './pattern';
import { type MetronomePrefs, readPrefs, writePrefs } from './prefs';
import type { Preset } from './presets';
import {
  buildPattern,
  DEFAULT_SHAPE,
  initialTempo,
  leftSong,
  origin as originOf,
  type Shape,
  startedFrom,
  type Started,
  type TempoState,
  type TrackInfo,
  withFollow,
  withManualBpm,
  withReset,
  withTrack,
} from './tempoState';
import { useMetronome, type UseMetronomeOptions } from './useMetronome';

export type MetronomeProviderProps = Partial<Omit<UseMetronomeOptions, 'timbre'>> & {
  children: ReactNode;
};

function sameTrack(a: TrackInfo | null, b: TrackInfo): boolean {
  return a !== null && a.songId === b.songId && a.bpm === b.bpm && a.title === b.title;
}

/**
 * Metrônomo no nível do app (como o PadProvider): sobrevive às trocas de tela. Guarda o padrão
 * (BPM, compasso, acentos e subdivisão) e a origem do BPM: seguir a cifra aberta ou manual.
 * Manual não para ao trocar de cifra; "da cifra" para ao abrir outra cifra, ao mudar ou remover
 * o BPM dela, e ao tocar em Parar. Não liga sozinho e para ao desmontar.
 */
export function MetronomeProvider({
  children,
  storage: storageProp,
  ...options
}: MetronomeProviderProps) {
  const [storage] = useState(() => storageProp ?? localStorageOrUndefined(window));
  const [prefs, setPrefsState] = useState<MetronomePrefs>(() => readPrefs(storage));
  const prefsRef = useRef(prefs);

  const metronome = useMetronome({ ...options, storage, timbre: prefs.timbre });
  const {
    status,
    anchor,
    volume,
    muted,
    now,
    toggle: startEngine,
    update,
    setVolume,
    setMuted,
    setTimbre,
    playDetent: detent,
    stop,
  } = metronome;

  const [tempo, setTempoState] = useState<TempoState>(initialTempo);
  const [shape, setShapeState] = useState<Shape>(DEFAULT_SHAPE);
  const [started, setStartedState] = useState<Started | null>(null);
  const tempoRef = useRef(tempo);
  const shapeRef = useRef(shape);
  const startedRef = useRef(started);

  // Refs espelham o estado: os toques leem o valor atual de forma síncrona.
  const commit = useCallback((t: TempoState, s: Shape) => {
    tempoRef.current = t;
    shapeRef.current = s;
    setTempoState(t);
    setShapeState(s);
  }, []);

  const setStarted = useCallback((next: Started | null) => {
    startedRef.current = next;
    setStartedState(next);
  }, []);

  /** Muda o padrão; o motor só reage se estiver tocando (o hook ignora o resto). */
  const applyLive = useCallback(
    (t: TempoState, s: Shape) => {
      commit(t, s);
      update(buildPattern(t, s));
    },
    [commit, update],
  );

  /** Ajuste manual com o clique ligado: a origem vira manual (não para ao trocar de cifra). */
  const syncStarted = useCallback(
    (t: TempoState) => {
      if (startedRef.current) setStarted(startedFrom(t));
    },
    [setStarted],
  );

  const stopIfLeft = useCallback(
    (songId: string, bpm: number | undefined) => {
      if (!leftSong(startedRef.current, { songId, bpm })) return;
      setStarted(null);
      stop();
    },
    [setStarted, stop],
  );

  // Erro: o metrônomo já não toca a música; sem isto, a próxima troca de cifra chamaria stop() e
  // apagaria a mensagem de erro (que é o que o membro vê para tentar de novo).
  useEffect(() => {
    if (status === 'error') startedRef.current = null;
  }, [status]);

  const setTrack = useCallback(
    (track: TrackInfo) => {
      stopIfLeft(track.songId, track.bpm);
      const t = tempoRef.current;
      if (sameTrack(t.track, track)) return;
      applyLive(withTrack(t, track), shapeRef.current);
    },
    [applyLive, stopIfLeft],
  );

  const openSong = useCallback(
    (songId: string, bpm: number | undefined) => {
      stopIfLeft(songId, bpm);
      const t = tempoRef.current;
      // A música atual perdeu o BPM: deixa de ser a atual, e a origem "Da cifra" volta a valer só com BPM.
      if (bpm === undefined && t.track?.songId === songId) {
        applyLive(withTrack(t, null), shapeRef.current);
      }
    },
    [applyLive, stopIfLeft],
  );

  const toggle = useCallback(() => {
    if (status === 'playing' || status === 'loading') {
      setStarted(null);
      stop();
      return;
    }
    const t = tempoRef.current;
    const s = shapeRef.current;
    setStarted(startedFrom(t));
    startEngine(buildPattern(t, s));
  }, [status, setStarted, startEngine, stop]);

  /**
   * Botão da cifra: para só se o clique já parte desta cifra; em qualquer outro caso liga (ou
   * troca ao vivo) com o BPM e o padrão desta cifra, com origem "Da cifra".
   */
  const toggleFromSong = useCallback(
    (track: TrackInfo) => {
      const running = status === 'playing' || status === 'loading';
      const current = startedRef.current;
      if (running && current?.follow && current.songId === track.songId) {
        setStarted(null);
        stop();
        return;
      }
      const t = withFollow(withTrack(tempoRef.current, track));
      const s = shapeRef.current;
      commit(t, s);
      setStarted(startedFrom(t));
      // Já tocando (ou carregando): troca o padrão sem recomeçar. `update` guarda o padrão para
      // o início quando ainda carrega; o motor só reage se estiver tocando.
      if (running) update(buildPattern(t, s));
      else startEngine(buildPattern(t, s));
    },
    [status, commit, setStarted, startEngine, stop, update],
  );

  const setBpm = useCallback(
    (bpm: number) => {
      const t = withManualBpm(tempoRef.current, bpm);
      applyLive(t, shapeRef.current);
      syncStarted(t);
    },
    [applyLive, syncStarted],
  );

  const followTrack = useCallback(() => {
    const t = withFollow(tempoRef.current);
    applyLive(t, shapeRef.current);
    syncStarted(t);
  }, [applyLive, syncStarted]);

  const setNumerator = useCallback(
    (numerator: number) => {
      const s = shapeRef.current;
      applyLive(tempoRef.current, {
        ...s,
        numerator,
        accents: resizeAccents(s.accents, numerator),
      });
    },
    [applyLive],
  );

  const setDenominator = useCallback(
    (denominator: Denominator) => {
      applyLive(tempoRef.current, { ...shapeRef.current, denominator });
    },
    [applyLive],
  );

  const setMeter = useCallback(
    (numerator: number, denominator: Denominator, accents: readonly Accent[]) => {
      applyLive(tempoRef.current, {
        ...shapeRef.current,
        numerator,
        denominator,
        accents: [...accents],
      });
    },
    [applyLive],
  );

  const cycleAccent = useCallback(
    (index: number) => {
      const s = shapeRef.current;
      const current: Accent | undefined = s.accents[index];
      if (current === undefined) return;
      const accents = [...s.accents];
      accents[index] = nextAccent(current);
      applyLive(tempoRef.current, { ...s, accents });
    },
    [applyLive],
  );

  const setSubdivision = useCallback(
    (subdivision: Subdivision) => {
      applyLive(tempoRef.current, { ...shapeRef.current, subdivision });
    },
    [applyLive],
  );

  const applyPreset = useCallback(
    (preset: Preset) => {
      const t = withManualBpm(tempoRef.current, preset.bpm);
      // Os acentos passam pela mesma regra de tamanho e faixa do padrão: nunca um índice inválido.
      const s: Shape = {
        numerator: preset.numerator,
        denominator: preset.denominator,
        accents: resizeAccents(preset.accents.map(toAccent), preset.numerator),
        subdivision: preset.subdivision,
      };
      applyLive(t, s);
      syncStarted(t);
    },
    [applyLive, syncStarted],
  );

  const reset = useCallback(() => {
    setStarted(null);
    stop();
    commit(withReset(tempoRef.current), DEFAULT_SHAPE);
  }, [commit, setStarted, stop]);

  const setPrefs = useCallback(
    (patch: Partial<MetronomePrefs>) => {
      const next = { ...prefsRef.current, ...patch };
      prefsRef.current = next;
      setPrefsState(next);
      writePrefs(storage, next);
      if (patch.timbre !== undefined) setTimbre(next.timbre);
    },
    [storage, setTimbre],
  );

  const playDetent = useCallback(() => {
    if (prefsRef.current.tick) detent();
  }, [detent]);

  const pattern = useMemo<Pattern>(() => buildPattern(tempo, shape), [tempo, shape]);
  const playingSongId = status === 'playing' && started?.follow ? started.songId : null;

  const value = useMemo<MetronomeContextValue>(
    () => ({
      status,
      anchor,
      pattern,
      origin: originOf(tempo),
      track: tempo.track,
      playingSongId,
      manualBpm: tempo.manualBpm,
      volume,
      muted,
      prefs,
      now,
      toggle,
      toggleFromSong,
      setTrack,
      openSong,
      setBpm,
      followTrack,
      setNumerator,
      setDenominator,
      setMeter,
      cycleAccent,
      setSubdivision,
      applyPreset,
      reset,
      setVolume,
      setMuted,
      setPrefs,
      playDetent,
      accents: shape.accents,
    }),
    [
      status,
      anchor,
      pattern,
      tempo,
      playingSongId,
      volume,
      muted,
      prefs,
      now,
      toggle,
      toggleFromSong,
      setTrack,
      openSong,
      setBpm,
      followTrack,
      setNumerator,
      setDenominator,
      setMeter,
      cycleAccent,
      setSubdivision,
      applyPreset,
      reset,
      setVolume,
      setMuted,
      setPrefs,
      playDetent,
      shape.accents,
    ],
  );

  return <MetronomeContext.Provider value={value}>{children}</MetronomeContext.Provider>;
}
