import { useRef, useState, type KeyboardEvent } from 'react';
import { PadVolume } from '../pad/PadVolume';
import { usePad } from '../pad/usePad';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { MetronomeIcon } from '../viewer/barIcons';

type Sound = 'pad' | 'metronome';
const PANEL_ID = 'playback-volume';

/** Nota musical (pad). Cor herdada (currentColor). */
function PadNoteIcon() {
  return (
    <svg
      aria-hidden="true"
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 18V5l12-2v13" />
      <circle cx={6} cy={18} r={3} />
      <circle cx={18} cy={16} r={3} />
    </svg>
  );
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
  const stopPad = () => pad?.toggle(pad.note ?? 'C', padOwnerForStop);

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
          <span className="playback-block-label">{label}</span>
          <span className="playback-block-value">Falhou</span>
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
        aria-expanded={expanded}
        aria-controls={expanded ? PANEL_ID : undefined}
        onClick={() => onBodyTap('pad')}
      >
        <span className="playback-block-label">{label}</span>{' '}
        <span className="playback-block-value">{value}</span>
      </button>
    );
  };

  const renderMetBody = () => {
    if (!metronome || !metActive) return null;
    const { numerator, denominator, bpm } = metronome.pattern;
    const name = single ? 'Metrônomo' : 'Tempo';
    if (metStatus === 'error') {
      return (
        <button
          ref={metBody}
          type="button"
          className="playback-block-body"
          aria-label="Metrônomo falhou. Tentar de novo"
          onClick={() => onBodyTap('metronome')}
        >
          <span className="playback-block-label">{name}</span>
          <span className="playback-block-value">Falhou</span>
        </button>
      );
    }
    if (metStatus === 'loading') {
      return (
        <button
          ref={metBody}
          type="button"
          className="playback-block-body"
          onClick={() => onBodyTap('metronome')}
        >
          <span className="playback-block-label">{name}</span>{' '}
          <span className="playback-block-value">…</span>
        </button>
      );
    }
    const expanded = open === 'metronome';
    const value = single ? `· ${numerator}/${denominator} · ${bpm} BPM` : `${bpm} BPM`;
    return (
      <button
        ref={metBody}
        type="button"
        className="playback-block-body"
        aria-expanded={expanded}
        aria-controls={expanded ? PANEL_ID : undefined}
        onClick={() => onBodyTap('metronome')}
      >
        <span className="playback-block-label">{name}</span>{' '}
        <span className="playback-block-value">{value}</span>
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
          ■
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
        ■
      </button>
    );
  };

  const blockClass = (sound: Sound, errored: boolean) =>
    [
      'playback-block',
      single ? 'is-full' : '',
      open === sound ? 'is-open' : '',
      errored ? 'is-error' : '',
    ]
      .filter(Boolean)
      .join(' ');

  const padErrored = padStatus === 'error';
  const metErrored = metStatus === 'error';

  const panel =
    open === 'pad' && pad ? (
      <div id={PANEL_ID} className="playback-volume">
        <PadNoteIcon />
        <span className="playback-volume-name">Pad</span>
        <PadVolume label="Volume do pad" volume={pad.volume} onChange={pad.setVolume} />
        <span className="playback-volume-value" aria-hidden="true">
          {Math.round(pad.volume * 100)}%
        </span>
      </div>
    ) : open === 'metronome' && metronome ? (
      <div id={PANEL_ID} className="playback-volume">
        <MetronomeIcon />
        <span className="playback-volume-name">Metrônomo</span>
        <PadVolume
          label="Volume do metrônomo"
          volume={metronome.volume}
          onChange={metronome.setVolume}
        />
        <span className="playback-volume-value" aria-hidden="true">
          {Math.round(metronome.volume * 100)}%
        </span>
      </div>
    ) : null;

  return (
    <div className="playback-blocks" onKeyDown={closeWithEscape}>
      {padActive && (
        <div className={blockClass('pad', padErrored)}>
          {renderPadBody()}
          {renderStop('pad')}
        </div>
      )}
      {metActive && (
        <div className={blockClass('metronome', metErrored)}>
          {renderMetBody()}
          {renderStop('metronome')}
        </div>
      )}
      {panel}
      {pad?.notice && (
        <p role="status" className="playback-notice">
          {pad.notice}
        </p>
      )}
    </div>
  );
}
