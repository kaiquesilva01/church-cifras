import { useEffect, useRef, useState } from 'react';
import { localStorageOrUndefined } from '../pwa/installPolicy';
import { BpmWheel } from './BpmWheel';
import { AccentBlocks } from './AccentBlocks';
import { CompassoSheet } from './CompassoSheet';
import {
  MoreIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusSmallIcon,
  ResetIcon,
  SpeakerIcon,
  StepIcon,
} from './icons';
import { MetronomeBpmSheet } from './MetronomeBpmSheet';
import { useMetronomeContext } from './MetronomeContext';
import { clampBpm, tempoMarking } from './pattern';
import { PresetSheet } from './PresetSheet';
import { parsePersonalPresets, type Preset, PRESETS_KEY } from './presets';
import { SUBDIVISION_ICONS, SubdivisionSheet } from './SubdivisionSheet';
import { TimbreSheet } from './TimbreSheet';
import { addTap, tapBpm } from './tap';
import { METRONOME_ERROR } from './useMetronome';
import { useBeatLight } from './useBeatLight';
import { useReducedMotion } from './useReducedMotion';

type Sheet = null | 'bpm' | 'compasso' | 'subdivisao' | 'timbre' | 'presets';

const TAP_FLASH_MS = 130;
const noNow = () => 0;

function readPersonal(storage: Pick<Storage, 'getItem'> | undefined): Preset[] {
  try {
    return parsePersonalPresets(storage?.getItem(PRESETS_KEY) ?? null);
  } catch {
    return [];
  }
}

function writePersonal(storage: Pick<Storage, 'setItem'> | undefined, presets: Preset[]): void {
  try {
    storage?.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // storage cheio ou bloqueado: o preset vale nesta sessão, só não fica salvo
  }
}

/**
 * Painel da aba Metrônomo da Banda (issue 166). Lê o provider do metrônomo: sem provider, não
 * renderiza nada. As folhas abrem pelos botões e só aparecem quando abertas.
 */
export function MetronomePanel() {
  const metronome = useMetronomeContext();
  const reducedMotion = useReducedMotion();
  const blocksRef = useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [storage] = useState(() => localStorageOrUndefined(window));
  const [personal, setPersonal] = useState<Preset[]>(() => readPersonal(storage));
  const [taps, setTaps] = useState<number[]>([]);
  const [tapping, setTapping] = useState(false);

  const status = metronome?.status ?? 'off';
  const anchor = metronome?.anchor ?? null;
  const now = metronome?.now ?? noNow;
  const prefs = metronome?.prefs;

  useBeatLight({
    anchor,
    active: status === 'playing',
    enabled: (prefs?.flash ?? false) && !reducedMotion,
    now,
    beats: blocksRef,
    markChildren: true,
  });

  useEffect(() => {
    if (!tapping) return;
    const timer = setTimeout(() => setTapping(false), TAP_FLASH_MS);
    return () => clearTimeout(timer);
  }, [tapping]);

  if (!metronome) return null;

  const { pattern, origin, track, volume, muted } = metronome;
  const bpm = pattern.bpm;
  const percent = Math.round(volume * 100);
  const playing = status === 'playing' || status === 'loading';
  const close = () => setSheet(null);

  function tap() {
    const next = addTap(taps, performance.now());
    setTaps(next);
    setTapping(true);
    const measured = tapBpm(next);
    if (measured !== null) metronome?.setBpm(measured);
  }

  function savePreset(preset: Preset) {
    const next = [...personal, preset];
    setPersonal(next);
    writePersonal(storage, next);
  }

  function deletePreset(name: string) {
    const next = personal.filter((p) => p.name !== name);
    setPersonal(next);
    writePersonal(storage, next);
  }

  const trackLabel = track?.title ?? '';

  return (
    <div className="met-panel">
      <div className="met-top">
        <button
          type="button"
          className="met-reset"
          aria-label="Parar e restaurar padrão"
          onClick={metronome.reset}
        >
          <ResetIcon />
        </button>
        <span className={origin === 'cifra' && track ? 'met-origin is-cifra' : 'met-origin'}>
          {origin === 'cifra' && track ? `Da cifra · ${trackLabel}` : 'Manual'}
        </span>
        <button
          type="button"
          className="met-preset-btn"
          aria-label="Gerenciar presets"
          onClick={() => setSheet('presets')}
        >
          <span className="met-preset-plus" aria-hidden="true">
            <PlusSmallIcon />
          </span>
          Preset
        </button>
      </div>

      <div className="met-accent">
        <AccentBlocks
          accents={pattern.accents}
          onCycle={metronome.cycleAccent}
          beatsRef={blocksRef}
        />
        <p className="met-hint">Toque num bloco para mudar o acento</p>
      </div>

      <div className="met-trio">
        <button type="button" aria-label="Fórmula de compasso" onClick={() => setSheet('compasso')}>
          {`${pattern.numerator}/${pattern.denominator}`}
        </button>
        <button type="button" aria-label="Subdivisão" onClick={() => setSheet('subdivisao')}>
          {SUBDIVISION_ICONS[pattern.subdivision]}
        </button>
        <button
          type="button"
          aria-label="Tap tempo"
          className={tapping && !reducedMotion ? 'met-tap tap-active' : 'met-tap'}
          onClick={tap}
        >
          Tap
          <span className="met-tap-hint">toque no ritmo</span>
        </button>
      </div>

      <div className="met-display">
        <button
          type="button"
          className="met-bpm"
          aria-label="Digitar o BPM"
          onClick={() => setSheet('bpm')}
        >
          <span className="met-tempo">{tempoMarking(bpm)}</span>
          <span className="met-value">{bpm}</span>
          <span className="met-bpm-unit">
            <span>BPM</span>
            <PencilIcon />
          </span>
        </button>
        {origin === 'manual' && track && (
          <button
            type="button"
            className="met-use-song"
            aria-label={`Usar da cifra · ${track.title} · ${track.bpm} BPM`}
            onClick={metronome.followTrack}
          >
            <span className="met-use-title">Usar da cifra</span>
            <span className="met-use-meta">{`${track.title} · ${track.bpm}`}</span>
          </button>
        )}
      </div>

      <div className="met-wheel-row">
        <button
          type="button"
          className="met-step"
          aria-label="Diminuir 1 BPM"
          onClick={() => metronome.setBpm(clampBpm(bpm - 1))}
        >
          <StepIcon plus={false} />
        </button>
        <BpmWheel
          bpm={bpm}
          onChange={metronome.setBpm}
          onDetent={metronome.playDetent}
          playing={status === 'playing'}
        />
        <button
          type="button"
          className="met-step"
          aria-label="Aumentar 1 BPM"
          onClick={() => metronome.setBpm(clampBpm(bpm + 1))}
        >
          <StepIcon plus />
        </button>
      </div>

      {status === 'loading' && <p role="status">Carregando metrônomo…</p>}
      {status === 'error' && (
        <div className="met-error" role="alert">
          <p>{METRONOME_ERROR}</p>
          <button type="button" className="btn" onClick={metronome.toggle}>
            Tentar de novo
          </button>
        </div>
      )}

      <div className="met-dock">
        <button
          type="button"
          className={status === 'playing' ? 'met-play is-stop' : 'met-play'}
          aria-label={playing ? 'Parar metrônomo' : 'Ligar metrônomo'}
          aria-pressed={playing}
          aria-busy={status === 'loading' || undefined}
          onClick={metronome.toggle}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <div className="met-volume-pill">
          <button
            type="button"
            className="met-mute"
            aria-label="Silenciar o metrônomo"
            aria-pressed={muted}
            onClick={() => metronome.setMuted(!muted)}
          >
            <SpeakerIcon muted={muted} />
          </button>
          <div className={muted ? 'met-volume-body is-muted' : 'met-volume-body'}>
            <div className="met-volume-head">
              <span className="met-volume-label">Volume</span>
              <span className="met-volume-value">{muted ? 'Mudo' : `${percent}%`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              aria-label="Volume do metrônomo"
              value={muted ? 0 : percent}
              style={{ ['--met-fill' as string]: `${muted ? 0 : percent}%` }}
              onChange={(event) => {
                // Mexer no volume com o mudo ligado também tira o mudo: o controle não trava em 0.
                if (muted) metronome.setMuted(false);
                metronome.setVolume(Number(event.currentTarget.value) / 100);
              }}
            />
          </div>
        </div>
        <button
          type="button"
          className="met-more"
          aria-label="Timbre e tátil"
          onClick={() => setSheet('timbre')}
        >
          <MoreIcon />
        </button>
      </div>

      <MetronomeBpmSheet
        open={sheet === 'bpm'}
        bpm={bpm}
        onConfirm={metronome.setBpm}
        onClose={close}
      />
      <CompassoSheet
        open={sheet === 'compasso'}
        numerator={pattern.numerator}
        denominator={pattern.denominator}
        accents={pattern.accents}
        onConfirm={({ numerator, denominator, accents }) =>
          metronome.setMeter(numerator, denominator, accents)
        }
        onClose={close}
      />
      <SubdivisionSheet
        open={sheet === 'subdivisao'}
        value={pattern.subdivision}
        onConfirm={metronome.setSubdivision}
        onClose={close}
      />
      <TimbreSheet
        open={sheet === 'timbre'}
        prefs={metronome.prefs}
        onPrefs={metronome.setPrefs}
        onClose={close}
      />
      <PresetSheet
        open={sheet === 'presets'}
        personal={personal}
        pattern={pattern}
        onSave={savePreset}
        onDelete={deletePreset}
        onLoad={(preset) => {
          metronome.applyPreset(preset);
          close();
        }}
        onClose={close}
      />
    </div>
  );
}
