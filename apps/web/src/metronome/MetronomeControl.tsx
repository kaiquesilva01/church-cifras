import { useRef } from 'react';
import { MetronomeIcon } from '../viewer/barIcons';
import { useBeatLight } from './useBeatLight';
import { METRONOME_ERROR, useMetronome } from './useMetronome';

export interface MetronomeControlProps {
  bpm: number;
}

/** Botão do metrônomo na barra da cifra: liga/desliga, luz no tempo, volume e erro. */
export function MetronomeControl({ bpm }: MetronomeControlProps) {
  const { status, startTime, volume, now, toggle, setVolume } = useMetronome({ bpm });
  const lightRef = useRef<HTMLSpanElement>(null);
  const beatsRef = useRef<HTMLSpanElement>(null);
  const playing = status === 'playing';

  useBeatLight({
    active: playing,
    start: startTime,
    bpm,
    now,
    light: lightRef,
    beats: beatsRef,
  });

  return (
    <div className="metronome-control">
      <button
        type="button"
        className="btn btn-icon"
        aria-label={playing ? 'Parar metrônomo' : 'Ligar metrônomo'}
        aria-pressed={playing}
        aria-busy={status === 'loading' || undefined}
        onClick={toggle}
      >
        <MetronomeIcon />
      </button>
      {playing && (
        <div className="metronome-panel">
          <span ref={lightRef} className="metronome-light" aria-hidden="true" />
          <span ref={beatsRef} className="metronome-beats" aria-hidden="true">
            <span>1</span>
            <span>2</span>
            <span>3</span>
            <span>4</span>
          </span>
          <span className="metronome-volume-label" aria-hidden="true">
            VOLUME
          </span>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume do metrônomo"
            value={Math.round(volume * 100)}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
          />
        </div>
      )}
      {status === 'error' && (
        <p role="alert" className="muted">
          {METRONOME_ERROR}
        </p>
      )}
    </div>
  );
}
