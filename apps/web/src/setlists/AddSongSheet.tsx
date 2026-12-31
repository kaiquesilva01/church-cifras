import { useMemo, useState } from 'react';
import { searchSongSections } from '../catalog/search';
import type { SongSummary } from '../catalog/types';
import { SearchInput } from '../ui/SearchInput';
import { Dialog } from '../viewer/Dialog';
import { defaultKeyFor } from './items';

export interface AddSongSheetProps {
  songs: SongSummary[];
  /** Músicas que já estão no repertório (ainda podem ser adicionadas de novo). */
  presentSongIds: ReadonlySet<string>;
  onAdd: (song: SongSummary) => void;
  onClose: () => void;
}

const FILTERS = ['Tudo', 'Músicas', 'Harpa'] as const;
type Filter = (typeof FILTERS)[number];

export function AddSongSheet({ songs, presentSongIds, onAdd, onClose }: AddSongSheetProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('Tudo');
  const { musicas, harpa } = useMemo(() => searchSongSections(songs, query), [songs, query]);
  const showMusicas = filter !== 'Harpa';
  const showHarpa = filter !== 'Músicas';
  const listed = [...(showMusicas ? musicas : []), ...(showHarpa ? harpa : [])];
  const trimmed = query.trim();
  const emptyMessage = trimmed
    ? `Nada encontrado para “${trimmed}”.`
    : songs.length === 0
      ? 'Nenhuma cifra ainda.'
      : filter === 'Harpa'
        ? 'Nenhum hino da Harpa ainda.'
        : 'Nenhuma música ainda.';

  const songList = (list: SongSummary[]) => (
    <ul className="list add-song-list">
      {list.map((song) => (
        <li key={song.id}>
          <button
            type="button"
            className="add-song-option"
            disabled={defaultKeyFor(song) === null}
            onClick={() => onAdd(song)}
          >
            <span className="song-title">{song.title}</span>
            <span className="muted">{song.artistName}</span>
            {presentSongIds.has(song.id) && <span className="pill pill-blue">já está</span>}
          </button>
        </li>
      ))}
    </ul>
  );

  const section = (title: string, list: SongSummary[]) => (
    <>
      <h2 className="section-title">{title}</h2>
      {songList(list)}
    </>
  );

  return (
    <Dialog titleId="add-song-title" align="top" onClose={onClose}>
      <div className="dialog-head">
        <div className="dialog-head-handle" aria-hidden="true" onClick={onClose}>
          <span className="sheet-handle" />
        </div>
        <div className="dialog-head-row">
          <h2 id="add-song-title" className="dialog-title">
            Adicionar música
          </h2>
          <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <SearchInput
          aria-label="Buscar música ou cantor…"
          placeholder="Buscar música ou cantor…"
          value={query}
          onChange={setQuery}
        />
        <div className="filter-row" role="group" aria-label="Filtrar resultados">
          {FILTERS.map((name) => (
            <button
              key={name}
              type="button"
              className="filter-chip"
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {listed.length === 0 && <p className="status">{emptyMessage}</p>}
      {filter === 'Tudo' ? (
        listed.length > 0 && songList(listed)
      ) : (
        <>
          {showMusicas && musicas.length > 0 && section('Músicas', musicas)}
          {showHarpa && harpa.length > 0 && section('Harpa', harpa)}
        </>
      )}
    </Dialog>
  );
}
