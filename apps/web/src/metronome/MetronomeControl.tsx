import { useEffect, useMemo, useRef } from 'react';
import { MetronomeIcon } from '../viewer/barIcons';
import { useMetronomeContext } from './MetronomeContext';
import { useBeatLight } from './useBeatLight';
import { useReducedMotion } from './useReducedMotion';
import { METRONOME_ERROR, patternForBpm, type MetronomeStatus } from './useMetronome';

export interface MetronomeControlProps {
  songId: string;
  title: string;
  bpm: number;
}

const noNow = () => 0;

/**
 * Botão do metrônomo na barra da cifra. Abrir a cifra com BPM a torna a música atual do provider;
 * o botão só mostra "tocando" quando o metrônomo toca o andamento desta música. Se o BPM muda,
 * deixa de ser a atual na mesma renderização (a luz não segue o tempo antigo) e o provider para.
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
  const playing = status === 'playing';

  const startTime = current ? (metronome?.startTime ?? null) : null;
  const anchor = useMemo(
    () => (startTime === null ? null : { start: startTime, pattern: patternForBpm(bpm) }),
    [startTime, bpm],
  );
  const reducedMotion = useReducedMotion();

  useBeatLight({
    active: playing,
    anchor,
    enabled: !reducedMotion,
    now: metronome?.now ?? noNow,
    light: lightRef,
    beats: beatsRef,
  });

  if (!metronome) return null;
  return (
    <div className="metronome-control">
      <button
        type="button"
        className="btn btn-icon"
        aria-label={playing ? 'Parar metrônomo' : 'Ligar metrônomo'}
        aria-pressed={playing}
        aria-busy={status === 'loading' || undefined}
        onClick={metronome.toggle}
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
          <button type="button" className="metronome-retry" onClick={metronome.toggle}>
            Tentar de novo
          </button>
        </>
      )}
    </div>
  );
}
