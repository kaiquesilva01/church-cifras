import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useSongsContext } from '../catalog/SongsProvider';
import { isTooOld, todayLocal } from '../setlists/dates';
import { songCount } from '../setlists/format';
import { SetlistFormDialog, type SetlistFormValue } from '../setlists/SetlistFormDialog';
import { SetlistItemRow } from '../setlists/SetlistItemRow';
import { useSetlistApi } from '../setlists/SetlistApiContext';
import type { SetlistsState } from '../setlists/SetlistsProvider';
import type { Setlist } from '../setlists/types';
import { looseSetlistsOn, setlistsOf } from './repertoire';
import type { Schedule } from './types';

const CREATE_FALLBACK = 'Não foi possível criar o repertório.';
const LINK_FALLBACK = 'Não foi possível ligar o repertório. Tente de novo.';
const OFFLINE = 'Sem conexão. Conecte-se à internet para mudar o repertório.';
const noop = () => undefined;

/** Aba Repertório da escala: os louvores ligados a ela, ou como criar e ligar um repertório. */
export function EscalaRepertorio({
  schedule,
  repertoire,
}: {
  schedule: Schedule;
  repertoire: SetlistsState;
}) {
  const base = useId();
  const api = useSetlistApi();
  const { songs, status: songsStatus } = useSongsContext();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const today = todayLocal(new Date());

  const linked = setlistsOf(repertoire.setlists, schedule.id);
  const loose = looseSetlistsOn(repertoire.setlists, schedule.date);
  const songsById = new Map(songs.map((song) => [song.id, song]));

  /** O botão tocado some quando dá certo: o foco vai para o título da aba. */
  async function write(action: () => Promise<unknown>, fallback: string, done: string) {
    if (busy) return;
    setError(null);
    if (!navigator.onLine) {
      setError(OFFLINE);
      return;
    }
    setBusy(true);
    try {
      await action();
      setCreating(false);
      setAnnounce(done);
      titleRef.current?.focus();
    } catch {
      setError(fallback);
    } finally {
      setBusy(false);
    }
  }

  const create = (value: SetlistFormValue) =>
    write(() => api.createSetlist({ ...value, items: [] }), CREATE_FALLBACK, 'Repertório criado.');
  const link = (setlist: Setlist) =>
    write(
      () => api.linkSchedule(setlist.id, schedule.id),
      LINK_FALLBACK,
      `${setlist.label} ligado a esta escala.`,
    );

  function setlistCard(setlist: Setlist) {
    return (
      <section
        key={setlist.id}
        aria-labelledby={`${base}-${setlist.id}`}
        className="escala-repertorio-item"
      >
        <div className="equipe-secao-topo">
          <h3 id={`${base}-${setlist.id}`} className="section-eyebrow">
            {setlist.label}
          </h3>
          <span className="equipe-secao-total">{songCount(setlist)}</span>
        </div>
        {setlist.items.length === 0 ? (
          <div className="empty-card">
            <p className="empty-card-title">Nenhum louvor ainda</p>
            <p className="empty-card-text">Abra o repertório para adicionar os louvores.</p>
          </div>
        ) : (
          <ul className="setlist-items">
            {setlist.items.map((item, index) => (
              <SetlistItemRow
                key={item.id}
                setlistId={setlist.id}
                item={item}
                song={songsById.get(item.songId)}
                position={index + 1}
                editable={false}
                onRemove={noop}
                onPickKey={noop}
              />
            ))}
          </ul>
        )}
        <Link to={`/repertorios/${setlist.id}`} className="btn escala-link-btn">
          Editar repertório
        </Link>
      </section>
    );
  }

  const loading = repertoire.status === 'loading' || songsStatus === 'loading';
  const failed = repertoire.status === 'error' || songsStatus === 'error';
  const expired = isTooOld(schedule.date, today);

  return (
    <div className="escala-repertorio">
      <h2 ref={titleRef} tabIndex={-1} className="section-eyebrow">
        Repertório
      </h2>
      <p role="status" className="sr-only">
        {announce}
      </p>
      {error && !creating && (
        <p role="alert" className="error-box">
          {error}
        </p>
      )}
      {failed ? (
        <p role="alert" className="error-box">
          Não foi possível carregar o repertório.
        </p>
      ) : loading ? (
        <p role="status" className="status">
          Carregando…
        </p>
      ) : (
        <>
          {linked.map(setlistCard)}
          {linked.length === 0 && (
            <>
              {loose.map((setlist) => (
                <div key={setlist.id} className="empty-card">
                  <p className="empty-card-title">
                    “{setlist.label}” é deste dia e está sem escala
                  </p>
                  <p className="empty-card-text">{songCount(setlist)}</p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    aria-label={`Ligar “${setlist.label}” a esta escala`}
                    disabled={busy}
                    onClick={() => void link(setlist)}
                  >
                    Ligar a esta escala
                  </button>
                </div>
              ))}
              <div className="empty-card">
                <p className="empty-card-title">Sem repertório ainda</p>
                <p className="empty-card-text">
                  {expired
                    ? 'Esta escala já passou há mais de um mês, e o repertório dela já expiraria.'
                    : 'Monte a lista de louvores desta escala.'}
                </p>
                {!expired && (
                  <button
                    type="button"
                    className={loose.length > 0 ? 'btn' : 'btn btn-primary'}
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setCreating(true);
                    }}
                  >
                    + Criar repertório deste dia
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
      {creating && (
        <SetlistFormDialog
          mode="create"
          schedule={schedule}
          today={today}
          busy={busy}
          error={error}
          onSave={(value) => void create(value)}
          onCancel={() => {
            setCreating(false);
            setError(null);
          }}
        />
      )}
    </div>
  );
}
