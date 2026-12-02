import { Link } from 'react-router';
import type { SongSummary } from '../catalog/types';
import { MinusIcon, RowChevronIcon } from './icons';
import { itemHref } from './navigation';
import type { RowDrag } from './SortableItems';
import type { SetlistItem } from './types';

export interface SetlistItemRowProps {
  setlistId: string;
  item: SetlistItem;
  /** `undefined` quando a música não existe mais no catálogo. */
  song: SongSummary | undefined;
  position: number;
  /** Pode editar: o tom é botão. */
  editable: boolean;
  /** Modo Organizar. Quem chama garante `organizing` só com `editable`. */
  organizing?: boolean;
  onRemove: () => void;
  onPickKey: () => void;
  /** Presente só para quem edita: ref/estilo do `li` e a alça. */
  drag?: RowDrag;
}

export function SetlistItemRow({
  setlistId,
  item,
  song,
  position,
  editable,
  organizing = false,
  onRemove,
  onPickKey,
  drag,
}: SetlistItemRowProps) {
  const title = song?.title ?? 'Música removida';
  // O tom salvo deixou de existir entre os tons da música: aparece riscado.
  const keyGone = song !== undefined && !song.keys.includes(item.key);
  const keyLabel = keyGone ? <s>{item.key}</s> : item.key;
  // Linha da lista única (sem cartão próprio): a classe de estado vai no li.
  const rowClass = [
    'setlist-item',
    song === undefined && 'setlist-item-missing',
    organizing ? 'is-organizing' : 'is-readonly',
  ]
    .filter(Boolean)
    .join(' ');

  const keyButton = (
    <button
      type="button"
      className="btn setlist-item-key"
      aria-label={`Tom ${item.key}${keyGone ? ' (indisponível)' : ''}, alterar`}
      onClick={onPickKey}
    >
      {keyLabel}
    </button>
  );

  if (organizing) {
    return (
      <li className={rowClass} data-item-id={item.id} ref={drag?.setNodeRef} style={drag?.style}>
        <button
          type="button"
          className="btn btn-icon setlist-item-remove"
          aria-label={`Remover ${title}`}
          onClick={onRemove}
        >
          <MinusIcon />
        </button>
        <span className="setlist-item-main">
          <span className="song-title">{title}</span>
          {song && <span className="setlist-item-artist">{song.artistName}</span>}
          {keyGone && <span className="setlist-item-warn">Tom {item.key} removido</span>}
        </span>
        {song === undefined ? (
          <span className="setlist-item-key" aria-hidden="true">
            ✕
          </span>
        ) : (
          keyButton
        )}
        {drag?.handle(title)}
      </li>
    );
  }

  return (
    <li className={rowClass} data-item-id={item.id} ref={drag?.setNodeRef} style={drag?.style}>
      <span className="setlist-item-number">{position}</span>
      <span className="setlist-item-main">
        {song ? (
          <Link
            to={itemHref(setlistId, item)}
            className="song-title setlist-item-link stretched-link"
          >
            <span className="setlist-item-name">{song.title}</span>
          </Link>
        ) : (
          <span className="song-title">{title}</span>
        )}
        {song && <span className="setlist-item-artist">{song.artistName}</span>}
        {keyGone && <span className="setlist-item-warn">Tom {item.key} removido</span>}
      </span>
      {song === undefined ? (
        <span className="setlist-item-key" aria-hidden="true">
          ✕
        </span>
      ) : editable ? (
        keyButton
      ) : (
        <span className="setlist-item-key">
          {keyLabel}
          {keyGone && <span className="sr-only"> (tom indisponível)</span>}
        </span>
      )}
      {song && (
        <span className="setlist-item-chevron" aria-hidden="true">
          <RowChevronIcon />
        </span>
      )}
    </li>
  );
}
