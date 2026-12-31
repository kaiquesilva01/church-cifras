import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { canDeleteSetlist, canEditSetlist, canEditSetlistDate } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { SongSummary } from '../catalog/types';
import { useSongsContext } from '../catalog/SongsProvider';
import { PlaybackBlocks } from './PlaybackBlocks';
import { UndoToast } from '../ui/UndoToast';
import { WhatsAppIcon } from '../viewer/barIcons';
import { ConfirmDialog } from '../viewer/ConfirmDialog';
import { AddSongSheet } from './AddSongSheet';
import { copyItems, defaultKeyFor, newItemId } from './items';
import { KeyPicker } from './KeyPicker';
import { BackChevronIcon, DotsIcon, PlusIcon, ReorderIcon } from './icons';
import { buildShareMessage, resolveShareLines } from './shareMessage';
import { shareText } from './shareText';
import { RehearsalLine } from './RehearsalLine';
import { SetlistFormDialog, type SetlistFormValue } from './SetlistFormDialog';
import { SetlistNotFound } from './SetlistNotFound';
import { SetlistItemRow } from './SetlistItemRow';
import { SortableItems } from './SortableItems';
import type { SetlistApi } from './setlistApi';
import type { SetlistItem, SetlistOp } from './types';
import { useDismissable } from '../ui/useDismissable';
import { UpdateBanner } from './UpdateBanner';
import { useActiveSetlist, type ActiveSetlist } from './useActiveSetlist';
import { shortDate, songCount, weekdayOf } from './format';
import { applySetlistOp } from './ops';
import { todayLocal } from './dates';

const BACK = '/?aba=repertorios';
/** Tempo que a confirmação "Link copiado." fica na tela (computador, sem Web Share). */
const COPIED_NOTE_MS = 3000;

const RESULT_MESSAGES = {
  noop: 'Esse item já tinha sido alterado por outra pessoa.',
  full: 'O repertório está cheio (40 louvores).',
  gone: 'Este repertório foi removido.',
  error: 'Não foi possível salvar a alteração.',
} as const;

type Dialogs = 'none' | 'add' | 'edit' | 'duplicate' | 'delete';
type Mode = 'read' | 'organize';
type EditResult = Awaited<ReturnType<ActiveSetlist['edit']>>;

const HINT_READ_EDIT = 'Toque na música para abrir · no tom para mudar';
const HINT_READ = 'Toque na música para abrir';
const HINT_ORGANIZE = 'Segure e arraste pelos pontinhos para mudar a ordem';

export function SetlistPage({ api }: { api: SetlistApi }) {
  const active = useActiveSetlist();
  const auth = useAuth();
  const { songs, status: songsStatus } = useSongsContext();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialogs>('none');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRoot = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { onBlur: onMenuBlur } = useDismissable({
    open: menuOpen,
    onClose: closeMenu,
    root: menuRoot,
    trigger: menuTrigger,
  });
  const [pickingKeyOf, setPickingKeyOf] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<'copied' | 'error' | null>(null);
  const [now] = useState(() => new Date());
  const [mode, setMode] = useState<Mode>('read');
  const [undo, setUndo] = useState<{
    id: number;
    item: SetlistItem;
    afterItemId: string | null;
    /** Título da música removida (`null` se ela já não existe no catálogo). */
    title: string | null;
    focus: boolean;
  } | null>(null);
  const undoSeq = useRef(0);
  const [removeFailure, setRemoveFailure] = useState<{
    itemId: string;
    afterItemId: string | null;
  } | null>(null);
  const [undoFailure, setUndoFailure] = useState<{
    item: SetlistItem;
    afterItemId: string | null;
  } | null>(null);
  const [announce, setAnnounce] = useState('');
  const titleRef = useRef<HTMLHeadingElement>(null);
  const organizeRef = useRef<HTMLButtonElement>(null);
  const modeRef = useRef<Mode>(mode);
  // Calculado antes dos returns: só depende de `active`, não de `items` ou `shown`.
  const canEdit = canEditSetlist(auth) && active !== null && !active.removed;
  const organizing = mode === 'organize' && canEdit;
  // Quem perde a permissão volta a leitura (ajuste de estado durante o render).
  if (!canEdit && mode !== 'read') setMode('read');
  useEffect(() => {
    // Foco ao trocar de modo; não no primeiro render.
    if (modeRef.current === mode) return;
    modeRef.current = mode;
    if (mode === 'organize') titleRef.current?.focus();
    else organizeRef.current?.focus();
  }, [mode]);

  // Depois de "Desfazer" o item volta com o novo estado: o foco vai à alça (Organizar) ou ao link.
  // Roda a cada render até a linha aparecer (o update é otimista; em falha, zera em `insertBack`).
  const pageRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef<string | null>(null);
  useEffect(() => {
    const id = restoreFocus.current;
    if (id === null) return;
    const row = Array.from(
      pageRef.current?.querySelectorAll<HTMLElement>('[data-item-id]') ?? [],
    ).find((el) => el.dataset.itemId === id);
    if (!row) return;
    restoreFocus.current = null;
    row.querySelector<HTMLElement>('.setlist-item-handle, .setlist-item-link')?.focus();
  });

  useEffect(() => {
    if (shareNote !== 'copied') return;
    const timer = window.setTimeout(() => setShareNote(null), COPIED_NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [shareNote]);

  const songsById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  // Antes dos returns (hook): títulos para os anúncios de arrastar; estável enquanto os itens não mudam.
  const shownItems = active?.shown?.items;
  const titles = useMemo(
    () =>
      new Map(
        (shownItems ?? []).map((i) => [i.id, songsById.get(i.songId)?.title ?? 'Música removida']),
      ),
    [shownItems, songsById],
  );

  if (!active || active.status === 'not-found') return <SetlistNotFound />;
  if (active.status === 'error') {
    return (
      <section>
        <p role="alert" className="error">
          Não foi possível carregar o repertório.
        </p>
        <Link to={BACK} className="back">
          Voltar aos repertórios
        </Link>
      </section>
    );
  }
  if (songsStatus === 'error') {
    // Sem o catálogo não dá para saber quais músicas existem: não mostramos a lista
    // (senão tudo apareceria como "Música removida") nem controles que dependem dela.
    return (
      <section>
        <p role="alert" className="error">
          Não foi possível carregar as músicas.
        </p>
        <Link to={BACK} className="back">
          Voltar aos repertórios
        </Link>
      </section>
    );
  }
  const { shown } = active;
  if (active.status === 'loading' || !shown || songsStatus === 'loading') {
    return (
      <p role="status" className="status">
        Carregando…
      </p>
    );
  }

  const items = shown.items;
  // Edição parte do estado mais novo: um ensaio gravado em outro aparelho (ainda não aceito
  // no banner) não pode ser apagado ao salvar só o rótulo.
  const newest = active.latest ?? shown;
  // Recalculado a cada render (não fixado ao montar): o PWA pode ficar aberto por dias, e o
  // diálogo recebe este `today` ao abrir (Duplicar, Editar e os limites de data).
  const today = todayLocal(new Date());
  const canDelete = canDeleteSetlist(auth, newest.date, today);
  const dateLocked = !canEditSetlistDate(auth, newest.date, today);

  const run = async (op: SetlistOp, report = true): Promise<EditResult> => {
    setMessage(null);
    const result = await active.edit(op);
    if (report && result !== 'ok') setMessage(RESULT_MESSAGES[result]);
    return result;
  };

  const removeItem = async (itemId: string, afterItemId: string | null): Promise<void> => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;
    setRemoveFailure(null);
    setUndoFailure(null);
    const result = await run({ type: 'remove', itemId }, false);
    if (result === 'ok') {
      const song = songsById.get(item.songId);
      setUndo({
        id: ++undoSeq.current,
        item,
        afterItemId,
        title: song ? song.title : null,
        // Em Organizar o botão de remover some: o foco vai para o Desfazer.
        focus: organizing,
      });
    } else if (result === 'error') {
      setRemoveFailure({ itemId, afterItemId });
    } else {
      setMessage(RESULT_MESSAGES[result]);
    }
  };

  const insertBack = async (item: SetlistItem, afterItemId: string | null): Promise<void> => {
    setUndoFailure(null);
    const result = await run({ type: 'insert', item, afterItemId }, false);
    if (result !== 'ok') restoreFocus.current = null;
    if (result === 'error') setUndoFailure({ item, afterItemId });
    else if (result !== 'ok') setMessage(RESULT_MESSAGES[result]);
  };

  const undoRemove = async (): Promise<void> => {
    if (!undo) return;
    setUndo(null);
    restoreFocus.current = undo.item.id;
    await insertBack(undo.item, undo.afterItemId);
  };

  const moveItem = async (itemId: string, afterItemId: string | null): Promise<void> => {
    const next = applySetlistOp(items, { type: 'move', itemId, afterItemId }).items;
    const result = await run({ type: 'move', itemId, afterItemId });
    if (result === 'ok') {
      setAnnounce(`Posição ${next.findIndex((i) => i.id === itemId) + 1} de ${next.length}`);
    }
  };

  const addSong = (song: SongSummary): void => {
    const key = defaultKeyFor(song);
    if (key === null) return;
    void run({ type: 'add', item: { id: newItemId(), songId: song.id, key } });
  };

  const closeDialog = (): void => {
    setDialog('none');
    setDialogError(null);
  };

  const saveMeta = async (value: SetlistFormValue): Promise<void> => {
    setBusy(true);
    setDialogError(null);
    try {
      if (dialog === 'duplicate') {
        const id = await api.createSetlist({ ...value, items: copyItems(items) });
        navigate(`/repertorios/${id}`);
      } else {
        await api.updateSetlistMeta(active.id, value);
        // Edição própria mostra o estado confirmado (§6.4), não um aviso de mudança alheia.
        active.accept();
      }
      closeDialog();
    } catch {
      setDialogError(
        dialog === 'duplicate'
          ? 'Não foi possível duplicar o repertório.'
          : 'Não foi possível salvar o repertório.',
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    setDialogError(null);
    try {
      await api.deleteSetlist(active.id);
      navigate(BACK, { state: { notice: 'Repertório apagado.' } });
    } catch {
      setDialogError('Não foi possível apagar o repertório.');
      setBusy(false);
    }
  };

  const share = async (): Promise<void> => {
    setShareNote(null);
    const text = buildShareMessage({
      label: shown.label,
      date: shown.date,
      items: resolveShareLines(items, songsById),
      link: `${window.location.origin}/repertorios/${shown.id}`,
    });
    try {
      if ((await shareText(text)) === 'copied') setShareNote('copied');
    } catch {
      setShareNote('error');
    }
  };

  const pickingItem = items.find((i) => i.id === pickingKeyOf);
  const pickingSong = pickingItem ? songsById.get(pickingItem.songId) : undefined;

  return (
    <section ref={pageRef} className="setlist-page">
      <div className="setlist-header">
        {organizing ? (
          <h2 ref={titleRef} tabIndex={-1} className="setlist-organizing-title">
            Organizando
          </h2>
        ) : (
          <Link to={BACK} className="back">
            <BackChevronIcon />
            Voltar
          </Link>
        )}
        <div className="setlist-header-actions">
          {organizing ? (
            <button
              type="button"
              className="btn btn-primary setlist-done"
              onClick={() => {
                // O aviso de falha é do Organizar: não fica cobrindo a leitura.
                setRemoveFailure(null);
                setUndoFailure(null);
                setMode('read');
              }}
            >
              Concluir
            </button>
          ) : (
            canEdit && (
              <>
                <button
                  ref={organizeRef}
                  type="button"
                  className="btn setlist-organize"
                  onClick={() => setMode('organize')}
                >
                  <ReorderIcon />
                  Organizar
                </button>
                <div className="setlist-menu" ref={menuRoot} onBlur={onMenuBlur}>
                  <button
                    ref={menuTrigger}
                    type="button"
                    className="btn btn-icon setlist-more"
                    aria-label="Menu do repertório"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                  >
                    <DotsIcon />
                  </button>
                  {menuOpen && (
                    <div role="menu" className="setlist-menu-list">
                      {(
                        [
                          ['edit', 'Editar data, rótulo e ensaio'],
                          ['duplicate', 'Duplicar'],
                          ...(canDelete ? [['delete', 'Apagar'] as const] : []),
                        ] as const
                      ).map(([target, label]) => (
                        <button
                          key={target}
                          type="button"
                          role="menuitem"
                          className="btn"
                          onClick={() => {
                            setMenuOpen(false);
                            setDialog(target);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )
          )}
        </div>
      </div>
      <div className="setlist-head">
        <p className="setlist-eyebrow">
          {weekdayOf(shown.date)} · {shortDate(shown.date)}
        </p>
        <h1 className="page-title">{shown.label}</h1>
        <RehearsalLine rehearsalAt={shown.rehearsalAt} now={now} clock count={songCount(shown)} />
      </div>
      {!organizing && <PlaybackBlocks />}
      {active.removed && (
        <div role="status" className="notice">
          <p>Este repertório foi removido.</p>
          <Link to={BACK}>Voltar aos repertórios</Link>
        </div>
      )}
      {!active.removed && active.hasChanges && <UpdateBanner onAccept={active.accept} />}
      {/* Falha de remover/desfazer: aviso fixo no lugar do Desfazer (não a caixa de erro do topo). */}
      {removeFailure && (
        <div role="alert" className="setlist-alert">
          <p>Não foi possível remover.</p>
          <button
            type="button"
            className="setlist-alert-action"
            onClick={() => void removeItem(removeFailure.itemId, removeFailure.afterItemId)}
          >
            Tentar de novo
          </button>
        </div>
      )}
      {undoFailure && (
        <div role="alert" className="setlist-alert">
          <p>Não foi possível desfazer.</p>
          <button
            type="button"
            className="setlist-alert-action"
            onClick={() => void insertBack(undoFailure.item, undoFailure.afterItemId)}
          >
            Tentar de novo
          </button>
        </div>
      )}
      {message && (
        <div role="alert" className="error-box">
          {message}
        </div>
      )}
      {items.length === 0 ? (
        // Organizando sem louvores: sem cartão; só o "Adicionar louvor" abaixo.
        !organizing && (
          <div className="empty-card setlist-empty">
            {canEdit ? (
              <>
                <p className="empty-card-title">Nenhum louvor ainda</p>
                <p className="empty-card-text">Toque em Adicionar para montar o repertório</p>
              </>
            ) : (
              <p className="empty-card-title">O repertório ainda não foi montado</p>
            )}
          </div>
        )
      ) : (
        <SortableItems
          items={items}
          editable={organizing}
          titles={titles}
          onMove={(itemId, afterItemId) => void moveItem(itemId, afterItemId)}
          renderRow={(item, index, drag) => (
            <SetlistItemRow
              key={item.id}
              setlistId={active.id}
              item={item}
              song={songsById.get(item.songId)}
              position={index + 1}
              editable={canEdit}
              organizing={organizing}
              onRemove={() => void removeItem(item.id, index > 0 ? items[index - 1]!.id : null)}
              onPickKey={() => setPickingKeyOf(item.id)}
              drag={drag}
            />
          )}
        />
      )}
      {items.length > 0 && (
        <p className="setlist-hint">
          {organizing ? HINT_ORGANIZE : canEdit ? HINT_READ_EDIT : HINT_READ}
        </p>
      )}
      {organizing && (
        <button type="button" className="setlist-add-card" onClick={() => setDialog('add')}>
          <PlusIcon />
          Adicionar louvor
        </button>
      )}
      {canEdit && !organizing && (
        <button type="button" className="fab setlist-fab" onClick={() => setDialog('add')}>
          <PlusIcon />
          Adicionar
        </button>
      )}
      {!organizing && !active.removed && (
        <button
          type="button"
          className="setlist-share"
          aria-label="Compartilhar repertório"
          onClick={() => void share()}
        >
          <WhatsAppIcon />
        </button>
      )}
      <p role="status" className={shareNote === 'copied' ? 'setlist-share-note' : 'sr-only'}>
        {shareNote === 'copied' ? 'Link copiado.' : ''}
      </p>
      {shareNote === 'error' && (
        <p role="alert" className="setlist-share-note is-error">
          Não foi possível compartilhar.
        </p>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>
      {undo && canEdit && (
        <UndoToast
          key={undo.id}
          message={
            undo.title === null ? (
              'Louvor removido'
            ) : (
              <>
                <b>{undo.title}</b> removida
              </>
            )
          }
          actionLabel="Desfazer"
          onAction={() => void undoRemove()}
          onExpire={() => setUndo(null)}
          autoFocus={undo.focus}
        />
      )}
      {dialog === 'add' && (
        <AddSongSheet
          songs={songs}
          presentSongIds={new Set(items.map((i) => i.songId))}
          onAdd={addSong}
          onClose={closeDialog}
        />
      )}
      {(dialog === 'edit' || dialog === 'duplicate') && (
        <SetlistFormDialog
          mode={dialog}
          initial={
            dialog === 'edit'
              ? {
                  date: newest.date,
                  label: newest.label,
                  rehearsalAt: newest.rehearsalAt,
                  scheduleId: newest.scheduleId,
                }
              : undefined
          }
          dateLocked={dialog === 'edit' && dateLocked}
          today={today}
          busy={busy}
          error={dialogError}
          onSave={(value) => void saveMeta(value)}
          onCancel={closeDialog}
        />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title="Apagar repertório"
          confirmLabel="Apagar repertório"
          busy={busy}
          error={dialogError}
          onConfirm={() => void remove()}
          onCancel={closeDialog}
        >
          Apagar “{shown.label}”? Essa ação não pode ser desfeita.
        </ConfirmDialog>
      )}
      {pickingItem && pickingSong && (
        <KeyPicker
          keys={pickingSong.keys}
          current={pickingItem.key}
          onPick={(key) => {
            setPickingKeyOf(null);
            void run({ type: 'setKey', itemId: pickingItem.id, key });
          }}
          onClose={() => setPickingKeyOf(null)}
        />
      )}
    </section>
  );
}
