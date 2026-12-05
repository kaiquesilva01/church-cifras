import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { PadVolume } from '../pad/PadVolume';
import type { PadNote } from '../pad/padNotes';
import { usePad } from '../pad/usePad';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { MetronomeBlockIcon, PadBlockIcon, SpeakerIcon, StopIcon } from './icons';

type Sound = 'pad' | 'metronome';
const PANEL_ID = 'playback-volume';

/** Posição do controle (0 a 100 %) para o trilho preenchido em `--color-accent` (ver CSS). */
function trackStyle(volume: number): CSSProperties {
  return { '--v': `${Math.round(volume * 100)}%` } as CSSProperties;
}

/**
 * Blocos de reprodução do Pad e do Metrônomo, abaixo do título do setlist.
 * Mostram qualquer som ativo, sem filtrar por dono. Fora dos providers conta como inativo.
 */
export function PlaybackBlocks() {
  const pad = usePad();
  const metronome = useMetronomeContext();
  const [open, setOpen] = useState<Sound | null>(null);
  const padBody = useRef<HTMLButtonElement>(null);
  const metBody = useRef<HTMLButtonElement>(null);
  // O provider zera `note` ao falhar; guardamos a última nota vista para tentar de novo na mesma tecla.
  const lastPadNote = useRef<PadNote | null>(null);
  useEffect(() => {
    if (pad?.note) lastPadNote.current = pad.note;
  }, [pad?.note]);
  const padStatus = pad?.status ?? 'off';
  const metStatus = metronome?.status ?? 'off';

  // A faixa só fica aberta enquanto o próprio som toca (ajuste de estado durante o render).
  if (
    (open === 'pad' && padStatus !== 'playing') ||
    (open === 'metronome' && metStatus !== 'playing')
  ) {
    setOpen(null);
  }

  if (!pad && !metronome) return null;
  if (padStatus === 'off' && metStatus === 'off') return null;

  const padActive = padStatus !== 'off';
  const metActive = metStatus !== 'off';
  const single = !(padActive && metActive);

  const padOwnerForStop = pad?.owner ?? { kind: 'free' as const };
  const stopPad = () => pad?.toggle(pad.note ?? lastPadNote.current ?? 'C', padOwnerForStop);

  const onBodyTap = (sound: Sound) => {
    if (sound === 'pad') {
      if (!pad) return;
      if (padStatus === 'error') return stopPad();
      if (padStatus !== 'playing') return;
    } else {
      if (!metronome) return;
      if (metStatus === 'error') return metronome.toggle();
      if (metStatus !== 'playing') return;
    }
    setOpen((current) => (current === sound ? null : sound));
  };

  const closeWithEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || open === null) return;
    const returnTo = open === 'pad' ? padBody.current : metBody.current;
    setOpen(null);
    returnTo?.focus();
  };

  const renderPadBody = () => {
    if (!pad || !padActive) return null;
    const label = 'Pad';
    if (padStatus === 'error') {
      return (
        <button
          ref={padBody}
          type="button"
          className="playback-block-body"
          aria-label="Pad falhou. Tentar de novo"
          onClick={() => onBodyTap('pad')}
        >
          <span className="playback-block-icon" aria-hidden="true">
            <PadBlockIcon />
          </span>
          <span className="playback-block-text">
            <span className="playback-block-label">{label}</span>
            <span className="playback-block-value">Falhou</span>
          </span>
        </button>
      );
    }
    const value = padStatus === 'loading' ? '…' : (pad.note ?? '…');
    const expanded = open === 'pad';
    return (
      <button
        ref={padBody}
        type="button"
        className="playback-block-body"
        // Nome completo: o rótulo e o valor são blocos separados, sem espaço entre eles na árvore.
        aria-label={`${label} ${value}`}
        aria-expanded={expanded}
        aria-controls={expanded ? PANEL_ID : undefined}
        onClick={() => onBodyTap('pad')}
      >
        <span className="playback-block-icon" aria-hidden="true">
          <PadBlockIcon />
        </span>
        <span className="playback-block-text">
          <span className="playback-block-label">{label}</span>
          <span className="playback-block-value">{value}</span>
        </span>
      </button>
    );
  };

  const renderMetBody = () => {
    if (!metronome || !metActive) return null;
    const { numerator, denominator, bpm } = metronome.pattern;
    const name = single ? `Metrônomo · ${numerator}/${denominator}` : 'Tempo';
    if (metStatus === 'error') {
      return (
        <button
          ref={metBody}
          type="button"
          className="playback-block-body"
          aria-label="Metrônomo falhou. Tentar de novo"
          onClick={() => onBodyTap('metronome')}
        >
          <span className="playback-block-icon" aria-hidden="true">
            <MetronomeBlockIcon />
          </span>
          <span className="playback-block-text">
            <span className="playback-block-label">{name}</span>
            <span className="playback-block-value">Falhou</span>
          </span>
        </button>
      );
    }
    if (metStatus === 'loading') {
      return (
        <button
          ref={metBody}
          type="button"
          className="playback-block-body"
          aria-label={`${name} …`}
          onClick={() => onBodyTap('metronome')}
        >
          <span className="playback-block-icon" aria-hidden="true">
            <MetronomeBlockIcon />
          </span>
          <span className="playback-block-text">
            <span className="playback-block-label">{name}</span>
            <span className="playback-block-value">…</span>
          </span>
        </button>
      );
    }
    const expanded = open === 'metronome';
    return (
      <button
        ref={metBody}
        type="button"
        className="playback-block-body"
        aria-label={`${name} ${bpm} BPM`}
        aria-expanded={expanded}
        aria-controls={expanded ? PANEL_ID : undefined}
        onClick={() => onBodyTap('metronome')}
      >
        <span className="playback-block-icon" aria-hidden="true">
          <MetronomeBlockIcon />
        </span>
        <span className="playback-block-text">
          <span className="playback-block-label">{name}</span>
          <span className="playback-block-value">
            {bpm}
            <span className="playback-block-unit"> BPM</span>
          </span>
        </span>
      </button>
    );
  };

  const renderStop = (sound: Sound) => {
    const status = sound === 'pad' ? padStatus : metStatus;
    if (status !== 'playing' && status !== 'loading') return null;
    if (sound === 'pad') {
      return (
        <button
          type="button"
          className="playback-block-stop"
          aria-label="Parar pad"
          onClick={stopPad}
        >
          <StopIcon />
        </button>
      );
    }
    return (
      <button
        type="button"
        className="playback-block-stop"
        aria-label="Parar metrônomo"
        onClick={() => metronome?.toggle()}
      >
        <StopIcon />
      </button>
    );
  };

  const blockClass = (sound: Sound, errored: boolean, loading: boolean) =>
    [
      'playback-block',
      open === sound ? 'is-open' : '',
      loading ? 'is-loading' : '',
      errored ? 'is-error' : '',
    ]
      .filter(Boolean)
      .join(' ');

  const padErrored = padStatus === 'error';
  const metErrored = metStatus === 'error';

  const panel =
    open === 'pad' && pad ? (
      <div id={PANEL_ID} className="playback-volume" style={trackStyle(pad.volume)}>
        <SpeakerIcon />
        <span className="playback-volume-name">Pad</span>
        <PadVolume label="Volume do pad" volume={pad.volume} onChange={pad.setVolume} />
        <span className="playback-volume-value" aria-hidden="true">
          {Math.round(pad.volume * 100)}%
        </span>
      </div>
    ) : open === 'metronome' && metronome ? (
      <div id={PANEL_ID} className="playback-volume" style={trackStyle(metronome.volume)}>
        <SpeakerIcon />
        <span className="playback-volume-name">Metrônomo</span>
        <PadVolume
          label="Volume do metrônomo"
          volume={metronome.volume}
          onChange={(volume) => {
            // Como no MetronomePanel: mexer no volume com o mudo ligado também tira o mudo.
            if (metronome.muted) metronome.setMuted(false);
            metronome.setVolume(volume);
          }}
        />
        <span className="playback-volume-value" aria-hidden="true">
          {Math.round(metronome.volume * 100)}%
        </span>
      </div>
    ) : null;

  return (
    <div className="playback" onKeyDown={closeWithEscape}>
      <div className="playback-row">
        {padActive && (
          <div className={blockClass('pad', padErrored, padStatus === 'loading')}>
            {renderPadBody()}
            {renderStop('pad')}
          </div>
        )}
        {metActive && (
          <div className={blockClass('metronome', metErrored, metStatus === 'loading')}>
            {renderMetBody()}
            {renderStop('metronome')}
          </div>
        )}
      </div>
      {panel}
      {pad?.notice && (
        <p role="status" className="playback-notice">
          {pad.notice}
        </p>
      )}
    </div>
  );
}
