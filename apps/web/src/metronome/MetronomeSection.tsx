import { type CSSProperties, useMemo, useRef } from 'react';
import { useMetronomeContext } from './MetronomeContext';
import { useBeatLight } from './useBeatLight';
import { useReducedMotion } from './useReducedMotion';
import { METRONOME_ERROR, patternForBpm } from './useMetronome';

/**
 * Seção "Metrônomo" da aba Banda: cartão do pad sobre a música atual (o último BPM informado por
 * uma cifra). Sem BPM manual: sem música com BPM, só a dica.
 */
export function MetronomeSection() {
  const metronome = useMetronomeContext();
  const lightRef = useRef<HTMLSpanElement>(null);
  const track = metronome?.track ?? null;
  const status = metronome?.status ?? 'off';
  const on = track !== null && status === 'playing';
  const percent = Math.round((metronome?.volume ?? 0.6) * 100);

  const startTime = metronome?.startTime ?? null;
  const bpm = track?.bpm ?? 0;
  const anchor = useMemo(
    () => (startTime === null || !track ? null : { start: startTime, pattern: patternForBpm(bpm) }),
    [startTime, bpm, track],
  );
  const reducedMotion = useReducedMotion();

  useBeatLight({
    active: on,
    anchor,
    enabled: !reducedMotion,
    now: metronome?.now ?? (() => 0),
    light: lightRef,
  });

  if (!metronome || !track) {
    return (
      <section>
        <h2 className="pad-label">Metrônomo</h2>
        <div className="pad-card">
          <div className="pad-card-row">
            <span className="met-box" aria-hidden="true">
              <span className="met-light" />
            </span>
            <div className="pad-card-text">
              <p role="status" className="pad-title">
                Metrônomo desligado
              </p>
              <p className="pad-context">Abra uma cifra com BPM</p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const title =
    status === 'playing'
      ? `${track.bpm} BPM`
      : status === 'loading'
        ? 'Carregando metrônomo…'
        : status === 'error'
          ? 'Metrônomo indisponível'
          : 'Metrônomo desligado';

  const failed = status === 'error';
  const cardClass = ['pad-card', 'met-card', on && 'is-playing', failed && 'is-error']
    .filter(Boolean)
    .join(' ');

  return (
    <section>
      <h2 className="pad-label">Metrônomo</h2>
      <div className={cardClass}>
        <div className="pad-card-row">
          <span className={failed ? 'met-box is-error' : 'met-box'} aria-hidden="true">
            <span ref={lightRef} className="met-light" />
          </span>
          <div className="pad-card-text">
            <p role="status" className="pad-title">
              {title}
            </p>
            {failed ? (
              <p role="alert" className="pad-context met-error">
                {METRONOME_ERROR}
              </p>
            ) : (
              <p className="pad-context">{track.title}</p>
            )}
          </div>
          {on ? (
            <button
              type="button"
              className="met-toggle is-stop"
              aria-label="Parar metrônomo"
              aria-pressed="true"
              onClick={metronome.toggle}
            >
              Parar
            </button>
          ) : failed ? (
            <button type="button" className="met-toggle" onClick={metronome.toggle}>
              Tentar de novo
            </button>
          ) : (
            <button
              type="button"
              className="met-toggle"
              aria-label="Ligar metrônomo"
              aria-pressed="false"
              aria-busy={status === 'loading' || undefined}
              onClick={metronome.toggle}
            >
              Ligar
            </button>
          )}
        </div>
        <div className="pad-volume" style={{ '--pad-volume': `${percent}%` } as CSSProperties}>
          <div className="pad-volume-head">
            <span>Volume</span>
            <span className="pad-volume-value">{percent}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            aria-label="Volume do metrônomo"
            value={percent}
            onChange={(event) => metronome.setVolume(Number(event.currentTarget.value) / 100)}
          />
        </div>
      </div>
    </section>
  );
}
