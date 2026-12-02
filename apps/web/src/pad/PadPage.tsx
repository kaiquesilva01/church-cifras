import { lazy, Suspense, useState, type CSSProperties } from 'react';
import { BandaTabs } from '../banda/BandaTabs';
import { initialBandaTab, readStoredTab, writeStoredTab, type BandaTab } from '../banda/bandaTab';
import { useSongsContext } from '../catalog/SongsProvider';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { shortDate } from '../setlists/format';
import { useSetlistsContext } from '../setlists/SetlistsProvider';
import { localStorageOrUndefined } from '../pwa/installPolicy';
import { ScreenHeader } from '../ui/ScreenHeader';
import { PAD_NOTES, padNoteFor, type PadNote } from './padNotes';
import type { PadOwner } from './padRoute';
import { PadVolume } from './PadVolume';
import { usePad } from './usePad';

/** Paper spelling of the tones (the pad itself keeps sharps). */
const TONE_LABEL: Record<PadNote, string> = {
  C: 'C',
  'C#': 'C#',
  D: 'D',
  'D#': 'Eb',
  E: 'E',
  F: 'F',
  'F#': 'F#',
  G: 'G',
  'G#': 'Ab',
  A: 'A',
  'A#': 'Bb',
  B: 'B',
};

const TONE_ORDER: readonly PadNote[] = PAD_NOTES;

const EQ_BARS = [10, 18, 24, 16, 8];

const FREE_OWNER: PadOwner = { kind: 'free' };

/** Carregado só quando a aba Metrônomo abre (fica fora do bundle inicial). */
const MetronomePanel = lazy(() =>
  import('../metronome/MetronomePanel').then((m) => ({ default: m.MetronomePanel })),
);

const IDLE_HINT = 'Toque em um tom para tocar';

/**
 * Pad e metrônomo da aba Banda: status, tons e volume do pad; andamento e volume do metrônomo da
 * música atual. The tone grid starts the pad from this tab (owner "free") or, while it plays,
 * crossfades to another tone without changing the owner.
 */
export function PadPage() {
  const pad = usePad();
  const { songs } = useSongsContext();
  const { setlists } = useSetlistsContext();
  const volume = pad?.volume ?? 0.6;
  const playing = pad?.status === 'playing' || pad?.status === 'loading';
  const metronome = useMetronomeContext();
  // Carregando conta como tocando, como no pad (o ponto da aba acende já no toque).
  const metronomePlaying = metronome?.status === 'playing' || metronome?.status === 'loading';
  const [storage] = useState(() => localStorageOrUndefined(window));
  // Lida uma vez na montagem: a aba que toca ao abrir, senão a última escolhida.
  const [tab, setTab] = useState<BandaTab>(() =>
    initialBandaTab({
      padPlaying: playing,
      metronomePlaying,
      stored: readStoredTab(storage),
    }),
  );

  const chooseTab = (next: BandaTab) => {
    setTab(next);
    writeStoredTab(storage, next);
  };

  const onTone = (tone: PadNote) => {
    if (!pad) return;
    if (pad.status === 'playing' && pad.note !== tone) pad.follow(tone);
    else pad.toggle(tone, FREE_OWNER);
  };

  const owner = pad?.owner ?? null;
  const song = owner?.kind === 'song' ? songs.find((s) => s.id === owner.songId) : undefined;
  const setlist =
    owner?.kind === 'setlist' ? setlists.find((s) => s.id === owner.setlistId) : undefined;
  const playingContext = playing
    ? song
      ? `${song.title} · ${song.artistName}`
      : setlist
        ? `${setlist.label} · ${shortDate(setlist.date)}`
        : null
    : null;
  // One line under the title keeps the card the same size off and playing: a failure notice
  // wins, then what is playing, then (only while off) how to start.
  const context = pad?.notice ?? playingContext ?? (playing ? null : IDLE_HINT);
  const sequence: string[] = setlist
    ? setlist.items.map((item) => padNoteFor(item.key) ?? item.key)
    : [];

  let title = 'Pad desligado';
  if (pad?.status === 'loading') title = 'Carregando pad…';
  else if (pad?.status === 'playing')
    title = `Tocando em ${TONE_LABEL[pad.note as PadNote] ?? pad.note ?? ''}`.trim();
  else if (pad?.status === 'error') title = 'Pad indisponível';

  return (
    <section>
      <ScreenHeader eyebrow="Fundo musical" title="Banda" />
      <BandaTabs
        tab={tab}
        onChange={chooseTab}
        padPlaying={playing}
        metronomePlaying={metronomePlaying}
      />
      <div role="tabpanel" id="banda-panel" aria-labelledby={`banda-tab-${tab}`}>
        {tab === 'pad' ? (
          <>
            <div className={playing ? 'pad-card is-playing' : 'pad-card'}>
              <div className="pad-card-row">
                <span className="pad-eq" aria-hidden="true">
                  {EQ_BARS.map((height) => (
                    <span key={height} style={{ height }} />
                  ))}
                </span>
                <div className="pad-card-text">
                  <p role="status" className="pad-title">
                    {title}
                  </p>
                  {context && <p className="pad-context">{context}</p>}
                </div>
                {playing && owner && pad && (
                  <button
                    type="button"
                    className="pad-stop"
                    onClick={() => pad.toggle(pad.note ?? 'C', owner)}
                  >
                    Parar
                  </button>
                )}
              </div>
              <div
                className="pad-volume"
                style={{ '--pad-volume': `${Math.round(volume * 100)}%` } as CSSProperties}
              >
                <div className="pad-volume-head">
                  <span>Volume</span>
                  <span className="pad-volume-value">{Math.round(volume * 100)}%</span>
                </div>
                {pad && <PadVolume volume={volume} onChange={pad.setVolume} />}
              </div>
            </div>
            {pad && (
              <>
                <h2 className="pad-label">Tons · toque para trocar</h2>
                <div className="pad-tones" role="group" aria-label="Tons do pad">
                  {TONE_ORDER.map((tone) => {
                    const current = pad.status === 'playing' && pad.note === tone;
                    const saved = !current && pad.cachedNotes.has(tone);
                    return (
                      <button
                        key={tone}
                        type="button"
                        className={
                          current
                            ? 'pad-tone is-current'
                            : saved
                              ? 'pad-tone is-cached'
                              : 'pad-tone'
                        }
                        aria-pressed={current}
                        aria-label={`Tocar tom ${TONE_LABEL[tone]}`}
                        onClick={() => onTone(tone)}
                      >
                        <span className="pad-tone-name">{TONE_LABEL[tone]}</span>
                        {current && <span className="pad-tone-tag">ATIVO</span>}
                        {current && <span className="pad-tone-dot" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {sequence.length > 0 && (
              <div className="pad-sequence">
                <h2 className="pad-label">No repertório · tons</h2>
                <ol className="pad-sequence-list">
                  {sequence.map((note, index) => (
                    <li
                      key={`${index}-${note}`}
                      className={playing && note === pad?.note ? 'is-current' : undefined}
                    >
                      {TONE_LABEL[note as PadNote] ?? note}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        ) : (
          <Suspense fallback={<MetronomeSkeleton />}>
            <MetronomePanel />
          </Suspense>
        )}
      </div>
    </section>
  );
}

function MetronomeSkeleton() {
  return (
    <div className="banda-skeleton" role="status">
      <span className="banda-skeleton-bar" aria-hidden="true" />
      <span className="banda-skeleton-text">Carregando metrônomo…</span>
    </div>
  );
}
