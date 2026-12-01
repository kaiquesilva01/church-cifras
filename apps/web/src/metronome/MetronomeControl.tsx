import { useEffect, useRef } from 'react';
import { MetronomeIcon } from '../viewer/barIcons';
import { useMetronomeContext } from './MetronomeContext';
import { useBeatLight } from './useBeatLight';
import { useReducedMotion } from './useReducedMotion';
import { METRONOME_ERROR, type MetronomeStatus } from './useMetronome';

export interface MetronomeControlProps {
  songId: string;
  title: string;
  bpm: number;
}

const noNow = () => 0;

/**
 * Botão do metrônomo na barra da cifra. Abrir a cifra com BPM a torna a música atual do provider.
 * "Parar" e a luz só aparecem quando o clique foi ligado por esta cifra (`playingSongId`); se o
 * metrônomo toca pela Banda, o botão mostra "Ligar" e o clique segue esta cifra.
 */
export function MetronomeControl({ songId, title, bpm }: MetronomeControlProps) {
  const metronome = useMetronomeContext();
  const setTrack = metronome?.setTrack;
  const lightRef = useRef<HTMLSpanElement>(null);
  const beatsRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setTrack?.({ songId, title, bpm });
  }, [setTrack, songId, title, bpm]);

  const current = metronome?.track?.songId === songId && metronome.track.bpm === bpm;
  const status: MetronomeStatus = current && metronome ? metronome.status : 'off';
  const lit = status === 'playing' && metronome?.playingSongId === songId;

  const anchor = lit ? (metronome?.anchor ?? null) : null;
  const reducedMotion = useReducedMotion();

  useBeatLight({
    active: lit,
    anchor,
    enabled: (metronome?.prefs.flash ?? false) && !reducedMotion,
    now: metronome?.now ?? noNow,
    light: lightRef,
    beats: beatsRef,
    markChildren: true,
  });

  if (!metronome) return null;
  const beatCount = metronome.pattern.numerator;

  return (
    <div className="metronome-control">
      <button
        type="button"
        className="btn btn-icon"
        aria-label={lit ? 'Parar metrônomo' : 'Ligar metrônomo'}
        aria-pressed={lit}
        aria-busy={status === 'loading' || undefined}
        onClick={() => {
          if (lit) metronome.toggle();
          else metronome.toggleFromSong({ songId, title, bpm });
        }}
      >
        <MetronomeIcon />
      </button>
      {lit && (
        <div className="metronome-panel">
          <span ref={lightRef} className="metronome-light" aria-hidden="true" />
          <span ref={beatsRef} className="metronome-beats" aria-hidden="true">
            {Array.from({ length: beatCount }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </span>
          <span className="metronome-volume-label" aria-hidden="true">
            VOLUME
          </span>
          <input
            type="range"
            min={0}
            max={100}
            aria-label="Volume do metrônomo"
            value={Math.round(metronome.volume * 100)}
            onChange={(e) => metronome.setVolume(Number(e.target.value) / 100)}
          />
        </div>
      )}
      {current && status === 'error' && (
        <>
          <p role="alert" className="muted">
            {METRONOME_ERROR}
          </p>
          <button
            type="button"
            className="metronome-retry"
            onClick={() => metronome.toggleFromSong({ songId, title, bpm })}
          >
            Tentar de novo
          </button>
        </>
      )}
    </div>
  );
}
