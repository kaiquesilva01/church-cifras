import { chooseFont, type FontBytesLoader, type FontId } from '@cifras/overlay/ops';
import type { ChordWriter } from '@cifras/overlay';
import {
  findKeyIndicator,
  keyFromSlug,
  parseKey,
  type KeyName,
  type Measure,
  type TextLine,
  type TextRun,
} from '@cifras/chords';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { canChangeKey, canManageSongs, canUpload } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { CatalogApi } from '../catalog/catalogApi';
import { deriveArtists } from '../catalog/search';
import { useSongsContext } from '../catalog/SongsProvider';
import { KeyChips } from '../search/KeyChips';
import { MetronomeControl } from '../metronome/MetronomeControl';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { PadControl } from '../pad/PadControl';
import { padOwnerFor } from '../pad/padRoute';
import { usePadViewerSync } from '../pad/usePadViewerSync';
import { CifraLoader } from '../ui/CifraLoader';
import { SetlistBar } from '../setlists/SetlistBar';
import { useActiveSetlist } from '../setlists/useActiveSetlist';
import { pdfFileName } from './fileName';
import { createDocCache } from './docCache';
import { BpmSheet } from './BpmSheet';
import { BPM_RANGE_MESSAGE } from './bpmInput';
import { ConfirmDialog } from './ConfirmDialog';
import { EditSongDialog } from './EditSongDialog';
import { KeyPanel } from './KeyPanel';
import { loadFontBytes } from './loadFonts';
import { storedTextToCifra } from './textCifra';
import { exportTextPdf } from './textPdf';
import { TextArrangementView } from './TextArrangementView';
import { ManageMenu, type ManageAction } from './ManageMenu';
import { PdfFrame } from './PdfFrame';
import { PdfPages, type PdfDocument } from './PdfPages';
import { saveGenerated } from './saveGenerated';
import { canSharePdf, pdfFile, sharePdf } from './sharePdf';
import { isPdfArrangement } from '../catalog/types';
import { pickTransposeSource } from './transposeSource';
import { SetlistNotices } from './SetlistNotices';
import { useNextPreload } from './useNextPreload';
import { useSongArrangements } from './useSongArrangements';
import { useTranspose } from './useTranspose';
import { useViewerSetlist, viewerUrl } from './useViewerSetlist';
import { WhatsAppIcon } from './barIcons';

type Loaded = { status: 'ready'; doc: PdfDocument; bytes: Uint8Array } | { status: 'error' };

const CACHED_DOCS = 3;

interface MediaQueryLike {
  matches: boolean;
  addEventListener(type: 'change', listener: () => void): void;
  removeEventListener(type: 'change', listener: () => void): void;
}

export interface ViewerPageProps {
  api: CatalogApi;
  songId: string;
  /** `?tom` slug of the open key, if any. */
  tomSlug: string | null;
  /** `?repertorio` and `?item`: set when the cifra was opened from a setlist. */
  setlistId?: string | null;
  itemId?: string | null;
  /** Opens the PDF bytes (pdf.js lives in the lazy route, not here). */
  openPdf: (bytes: Uint8Array) => Promise<PdfDocument>;
  /** Reads the text lines of an open document (pdf.js side, injected by the route). */
  readLines: (doc: PdfDocument) => Promise<TextLine[]>;
  loadFont?: FontBytesLoader;
  /** `VITE_CHORD_WRITER`: `rewrite` is a skeleton that cannot save yet. */
  writerMode?: 'overlay' | 'rewrite';
  writer?: ChordWriter;
  matchMedia?: (query: string) => MediaQueryLike;
}

const NO_OVERLAYS: never[] = [];
const WIDE_QUERY = '(min-width: 900px)';
const BOLD_FONT = /bold|black|heavy/i;

interface ManageState {
  action: ManageAction;
  /** Key captured when the delete-key dialog opened; it does not follow the URL. */
  key: KeyName | null;
  busy: boolean;
  error: string | null;
}

const errorCode = (error: unknown): string =>
  String((error as { code?: unknown } | null)?.code ?? '').replace(/^functions\//, '');

const defaultMode = (): 'overlay' | 'rewrite' =>
  import.meta.env.VITE_CHORD_WRITER === 'rewrite' ? 'rewrite' : 'overlay';

// pdf-lib and fontkit stay out of the initial bundle: they load when the panel prepares or confirms.
const loadOverlay = () => import('@cifras/overlay');

// Side panel from 900px wide up; a bottom sheet below.
function useWide(matchMedia?: ViewerPageProps['matchMedia']): boolean {
  // Memoized: a new bound function every render would resubscribe the listener every render.
  const query = useMemo(
    () =>
      matchMedia ??
      (typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null),
    [matchMedia],
  );
  const [wide, setWide] = useState(() => query?.(WIDE_QUERY).matches ?? false);
  useEffect(() => {
    if (!query) return;
    const list = query(WIDE_QUERY);
    const update = (): void => setWide(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return wide;
}

// Only the substitute fonts the transposition draws with: the bold runs (chords) and the key
// indicator's run. Everything else is measured with the tolerant fallback in `createMeasure`.
function neededFonts(lines: TextLine[]): FontId[] {
  const ids = new Set<FontId>();
  const add = (run: TextRun): void => {
    ids.add(chooseFont(run.fontName, BOLD_FONT.test(run.fontName)));
    ids.add(chooseFont(run.fontName, run.bold));
  };
  for (const line of lines) {
    for (const run of line.runs) {
      if (run.bold || BOLD_FONT.test(run.fontName)) add(run);
    }
  }
  const indicator = findKeyIndicator(lines);
  if (indicator) add(indicator.token.run);
  return [...ids];
}

type Prepared =
  | { doc: PdfDocument; status: 'ready'; lines: TextLine[]; measure: Measure }
  | { doc: PdfDocument; status: 'error' };

export function ViewerPage({
  api,
  songId,
  tomSlug,
  setlistId = null,
  itemId = null,
  openPdf,
  readLines,
  loadFont = loadFontBytes,
  writerMode = defaultMode(),
  writer,
  matchMedia,
}: ViewerPageProps) {
  const { status, songs } = useSongsContext();
  const auth = useAuth();
  const { user } = auth;
  const navigate = useNavigate();
  const song = songs.find((s) => s.id === songId);
  // Abrir a cifra (com ou sem BPM) para o metrônomo: se é outra música, ele para; na mesma, continua.
  const metronome = useMetronomeContext();
  const openSong = metronome?.openSong;
  const loadedSongId = song?.id;
  const loadedBpm = song?.bpm;
  useEffect(() => {
    if (loadedSongId !== undefined) openSong?.(loadedSongId, loadedBpm);
  }, [openSong, loadedSongId, loadedBpm]);
  const artistNames = useMemo(() => deriveArtists(songs).map((a) => a.name), [songs]);
  const { status: arrStatus, arrangements: allArrangements } = useSongArrangements(
    api,
    song ? song.id : null,
  );
  // Só PDF: o que a tela mostra e usa como fonte. A lista completa (allArrangements) conta texto
  // para existência de tom e "já salvo" (a Rule nega gerar por cima de texto).
  const arrangements = useMemo(() => allArrangements.filter(isPdfArrangement), [allArrangements]);
  const wide = useWide(matchMedia);

  // D20: URL > PDF feito à mão > texto feito à mão > primeiro. A escolha vê PDF e texto.
  const selected = useMemo(() => {
    const fromUrl = keyFromSlug(tomSlug ?? '');
    return (
      allArrangements.find((a) => a.key === fromUrl) ??
      allArrangements.find((a) => isPdfArrangement(a) && a.source === 'handmade') ??
      allArrangements.find((a) => !isPdfArrangement(a)) ??
      allArrangements[0] ??
      null
    );
  }, [allArrangements, tomSlug]);
  // Tom de texto: mostrado em HTML; sem transposição, sem pipeline de PDF e sem pad (D20, D24).
  const selectedText = selected && !isPdfArrangement(selected) ? selected : null;
  const selectedPdf = selected && isPdfArrangement(selected) ? selected : null;

  const setlist = useViewerSetlist({
    songId,
    setlistId,
    itemId,
    tomSlug,
    arrStatus,
    arrangementKeys: useMemo(() => allArrangements.map((a) => a.key), [allArrangements]),
    selectedKey: selected?.key ?? null,
  });

  // Texto não tem PDF para transpor: sem fonte e sem "Mudar tom".
  const source = useMemo(
    () => (selectedText ? null : pickTransposeSource(arrangements, selected?.key ?? null)),
    [arrangements, selected, selectedText],
  );
  const [panelOpen, setPanelOpen] = useState(false);
  // The preview is painted over the transpose source, so that is what shows while the panel is open.
  const displayed = panelOpen && source ? source : selectedPdf;

  const path = displayed?.storagePath ?? null;
  const [previewFailed, setPreviewFailed] = useState<string | null>(null);
  // Open documents by path (LRU of 3): going back to a key already seen is instant.
  const [docCache] = useState(() => createDocCache(CACHED_DOCS));
  const alive = useRef(false);
  const songIdRef = useRef(songId);
  useEffect(() => {
    songIdRef.current = songId;
  }, [songId]);
  const shownPath = useRef<string | null>(null);
  const inflight = useRef(new Set<string>());
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [failedPath, setFailedPath] = useState<string | null>(null);
  // The failure belongs to one path: moving to another one forgets it (a retry starts clean).
  if (failedPath !== null && failedPath !== path) setFailedPath(null);
  // Like failedPath: the share failure belongs to one arrangement (song and key), so another one forgets it.
  const shown = selectedText ?? displayed;
  const shareTarget = shown ? `${songId}:${shown.key}` : null;
  const [shareError, setShareError] = useState<string | null>(null);
  if (shareError !== null && shareError !== shareTarget) setShareError(null);
  const onPreviewError = useCallback(() => setPreviewFailed(path), [path]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      docCache.clear();
    };
  }, [docCache]);

  useEffect(() => {
    shownPath.current = path;
    if (!path) return;
    if (docCache.get(path) || inflight.current.has(path)) return;
    inflight.current.add(path);
    api
      .getPdfBytes(path)
      // pdf.js transfers the buffer to its worker: keep the original for the download.
      .then(async (bytes) => ({ bytes, doc: await openPdf(bytes.slice()) }))
      .then(({ bytes, doc }) => {
        // Even when this path is no longer open the document is worth keeping (unless we unmounted).
        if (!alive.current) return void doc.destroy?.();
        docCache.set(path, { doc, bytes }, shownPath.current ?? undefined);
        refresh();
      })
      .catch(() => setFailedPath(path))
      .finally(() => inflight.current.delete(path));
  }, [api, openPdf, path, docCache]);

  const cached = path ? docCache.peek(path) : undefined;
  const current: Loaded | null = cached
    ? { status: 'ready', doc: cached.doc, bytes: cached.bytes }
    : path && failedPath === path
      ? { status: 'error' }
      : null;
  const readyDoc = current?.status === 'ready' ? current.doc : null;
  useNextPreload({
    api,
    openPdf,
    docCache,
    alive,
    shownPath,
    enabled: readyDoc !== null,
    next: setlist.next,
    onLoaded: refresh,
  });

  // The pad follows the saved key (`selected`), never the preview the panel paints over the source.
  const activeSetlist = useActiveSetlist();
  const inSetlist = setlist.extraQuery !== '';
  const padOwner = padOwnerFor(songId, inSetlist ? setlistId : null);
  const setlistKeys = useMemo(
    () => (inSetlist ? (activeSetlist?.shown?.items.map((item) => item.key) ?? []) : []),
    [inSetlist, activeSetlist?.shown],
  );
  usePadViewerSync({ key: selected?.key ?? null, ready: readyDoc !== null, setlistKeys });

  // Panel open: read the source's chords and load the fonts they need (once per document).
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  useEffect(() => {
    if (!panelOpen || !readyDoc || prepared?.doc === readyDoc) return;
    let cancelled = false;
    readLines(readyDoc)
      .then(async (lines) => {
        const { createMeasure, loadFonts } = await loadOverlay();
        const fonts = await loadFonts(loadFont, neededFonts(lines));
        return { lines, measure: createMeasure(fonts, (message) => console.warn(message)) };
      })
      .then(({ lines, measure }) => {
        if (!cancelled) setPrepared({ doc: readyDoc, status: 'ready', lines, measure });
      })
      .catch(() => {
        if (!cancelled) setPrepared({ doc: readyDoc, status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [panelOpen, readyDoc, prepared, readLines, loadFont]);

  const ready = prepared?.doc === readyDoc && prepared?.status === 'ready' ? prepared : null;
  const sourceKey = useMemo(() => (source ? parseKey(source.key) : null), [source]);
  const { target, setTarget, plan, ops, collisions, keyCollision, suspects } = useTranspose({
    sourceLines: ready?.lines ?? null,
    sourceKey,
    measure: ready?.measure ?? null,
  });

  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  // The fixed bottom bar changes height (wraps) with the pad, the setlist row and the width: the page
  // keeps room for it. A callback ref also covers the bar appearing after the loading states.
  const [barHeight, setBarHeight] = useState<number | null>(null);
  const barObserver = useRef<ResizeObserver | null>(null);
  const barRef = useCallback((el: HTMLDivElement | null) => {
    barObserver.current?.disconnect();
    barObserver.current = null;
    if (!el) return setBarHeight(null);
    setBarHeight(el.offsetHeight);
    if (typeof ResizeObserver === 'undefined') return;
    barObserver.current = new ResizeObserver(() => setBarHeight(el.offsetHeight));
    barObserver.current.observe(el);
  }, []);
  const [busy, setBusy] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ key: string } | null>(null);
  const [manage, setManage] = useState<ManageState | null>(null);
  const [metaSaved, setMetaSaved] = useState(false);
  const [bpmSaved, setBpmSaved] = useState<'saved' | 'removed' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [canShare] = useState(canSharePdf);
  const [sharing, setSharing] = useState(false);
  // The key being deleted vanished (removed elsewhere): nothing left to confirm.
  const targetKey = manage?.action === 'delete-key' && !manage.busy ? manage.key : null;
  if (targetKey && arrStatus === 'ready' && !allArrangements.some((a) => a.key === targetKey)) {
    setManage(null);
  }
  const chordWriter = useMemo<ChordWriter>(
    () =>
      writer ?? {
        async write(bytes, plan) {
          const overlay = await loadOverlay();
          const real =
            writerMode === 'rewrite'
              ? overlay.createRewriteWriter()
              : overlay.createOverlayWriter(loadFont);
          return real.write(bytes, plan);
        },
      },
    [writer, writerMode, loadFont],
  );

  const closePanel = (): void => {
    setPanelOpen(false);
    setTarget(null);
    setGenerateError(null);
    // A failed preparation must not stick: opening the panel again tries again.
    setPrepared((prev) => (prev?.status === 'error' ? null : prev));
  };
  // Next/previous in a setlist keeps this component mounted (its doc cache feeds the preload), so
  // the per-song UI state is dropped here when the song changes.
  const [stateSongId, setStateSongId] = useState(songId);
  if (stateSongId !== songId) {
    setStateSongId(songId);
    closePanel();
    setPreviewFailed(null);
    setNotice(null);
    setManage(null);
    setMetaSaved(false);
    setBpmSaved(null);
    setMenuOpen(false);
    setShareError(null);
    setSharing(false);
  }
  const open = (key: string): void => {
    navigate(viewerUrl(songId, key, setlist.extraQuery), { replace: true });
  };

  const confirm = async (): Promise<void> => {
    if (!target || !source) return;
    if (allArrangements.some((a) => a.key === target)) {
      open(target);
      closePanel();
      return;
    }
    if (writerMode === 'rewrite' || !plan || current?.status !== 'ready' || !user) return;
    setBusy(true);
    setGenerateError(null);
    try {
      const bytes = await chordWriter.write(current.bytes, plan);
      const saved = await saveGenerated(api, {
        songId,
        key: target,
        bytes,
        derivedFromKey: source.key,
        chordCount: plan.chordCount,
        collisions,
        uid: user.uid,
      });
      // O membro pode ter trocado de cifra (ou saído) durante a geração: não o leve de volta.
      if (!alive.current || songIdRef.current !== songId) return;
      setNotice(saved.status === 'existing' ? { key: saved.key } : null);
      open(saved.key);
      closePanel();
    } catch {
      if (!alive.current || songIdRef.current !== songId) return;
      setGenerateError('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  if (status === 'loading') {
    return <CifraLoader />;
  }
  if (!song) {
    return status === 'error' ? (
      <p role="alert" className="error">
        Não foi possível carregar as cifras.
      </p>
    ) : (
      <p className="status">
        Música não encontrada. <Link to="/">Voltar</Link>
      </p>
    );
  }

  const share = async (): Promise<void> => {
    const arrangement = selectedText ?? displayed;
    const pdfBytes = current?.status === 'ready' ? current.bytes : null;
    if (!arrangement || (!selectedText && !pdfBytes)) return;
    const fileName = pdfFileName(song.title, song.artistName, arrangement.key);
    setShareError(null);
    setSharing(true);
    try {
      // Texto: o PDF é gerado agora, no clique, e não é gravado (D21). PDF: os bytes já estão abertos.
      const bytes = selectedText
        ? (await exportTextPdf(storedTextToCifra(song.title, selectedText.text), loadFontBytes)).pdf
        : pdfBytes;
      if (!bytes) return;
      await sharePdf(pdfFile(bytes, fileName));
    } catch {
      if (alive.current && songIdRef.current === songId) setShareError(shareTarget);
    } finally {
      if (alive.current && songIdRef.current === songId) setSharing(false);
    }
  };

  const admin = canManageSongs(auth);
  const canEditBpm = admin || canUpload(auth);
  // The Mudar tom panel and the manage menu/dialogs are never open together.
  const managing = menuOpen || manage !== null;
  const closeManage = (): void => setManage(null);
  const startManage = (action: ManageAction): void => {
    setMetaSaved(false);
    setBpmSaved(null);
    setManage({
      action,
      key: action === 'delete-key' ? (selected?.key ?? null) : null,
      busy: false,
      error: null,
    });
  };
  const fail = (action: ManageAction, error: unknown, fallback: string): void =>
    setManage((prev) => ({
      action,
      key: prev?.key ?? null,
      busy: false,
      error:
        errorCode(error) === 'failed-precondition' && error instanceof Error
          ? error.message
          : fallback,
    }));

  const saveMeta = async (value: { title: string; artistName: string }): Promise<void> => {
    if (value.title === song.title && value.artistName === song.artistName) {
      setManage(null);
      return;
    }
    setManage({ action: 'edit', key: null, busy: true, error: null });
    try {
      await api.updateSongMeta(songId, value);
      setManage(null);
      setMetaSaved(true);
    } catch (error) {
      setManage({
        action: 'edit',
        key: null,
        busy: false,
        error:
          errorCode(error) === 'already-exists'
            ? 'Já existe uma música com esse nome e cantor.'
            : 'Não foi possível salvar. Tente de novo.',
      });
    }
  };

  const saveBpm = async (value: number | null): Promise<void> => {
    if (value === (song.bpm ?? null)) {
      setManage(null);
      return;
    }
    setManage({ action: 'edit-bpm', key: null, busy: true, error: null });
    try {
      await api.updateSongBpm(songId, value);
      setManage(null);
      setBpmSaved(value === null ? 'removed' : 'saved');
    } catch (error) {
      setManage({
        action: 'edit-bpm',
        key: null,
        busy: false,
        error:
          errorCode(error) === 'invalid-argument'
            ? BPM_RANGE_MESSAGE
            : 'Não foi possível salvar o BPM. Tente de novo.',
      });
    }
  };

  const deleteKey = async (): Promise<void> => {
    const removed = manage?.key;
    if (manage?.action !== 'delete-key' || !removed) return;
    setManage({ action: 'delete-key', key: removed, busy: true, error: null });
    const leave = (): void => {
      const next = allArrangements.find((a) => a.key !== removed);
      setManage(null);
      navigate(next ? viewerUrl(songId, next.key, setlist.extraQuery) : setlist.backHref, {
        replace: true,
      });
    };
    try {
      await api.deleteArrangement(songId, removed);
      leave();
    } catch (error) {
      // Already gone (another admin got there first): same outcome as success.
      if (errorCode(error) === 'not-found') leave();
      else fail('delete-key', error, 'Não foi possível apagar o tom. Tente de novo.');
    }
  };

  const deleteWholeSong = async (): Promise<void> => {
    setManage({ action: 'delete-song', key: null, busy: true, error: null });
    try {
      await api.deleteSong(songId);
      navigate('/', { state: { notice: 'Música apagada.' } });
    } catch (error) {
      fail('delete-song', error, 'Não foi possível apagar a música. Tente de novo.');
    }
  };

  const canChange = canChangeKey(auth);
  const prepareFailed =
    current?.status === 'error' || (prepared?.doc === readyDoc && prepared?.status === 'error');
  const prepareError = prepareFailed ? 'Não foi possível preparar a troca de tom.' : null;
  const preparing = !prepareFailed && !ready;
  const savedKeys = allArrangements.map((a) => a.key);

  return (
    <section
      className={`viewer${panelOpen && wide ? ' has-side' : ''}${sheetHeight !== null ? ' has-sheet' : ''}${setlist.nav ? ' has-setlist' : ''}`}
      style={
        {
          ...(sheetHeight !== null ? { '--sheet-height': `${sheetHeight}px` } : null),
          ...(barHeight ? { '--bar-height': `${barHeight}px` } : null),
        } as CSSProperties
      }
    >
      <div className="viewer-body" inert={panelOpen && !wide}>
        <header className="viewer-head">
          <div className="viewer-title">
            <Link
              to={setlist.backHref}
              className="back-icon"
              aria-label="Voltar"
              onClick={(event) => {
                // Back to the exact previous screen (query, tab, scroll), not a fixed route.
                if (!setlist.backInApp) return;
                // Keep the browser's own handling of ctrl/cmd/shift/middle clicks (new tab/window).
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                navigate(-1);
              }}
            >
              <span aria-hidden="true">‹</span>
            </Link>
            <h1>{song.title}</h1>
          </div>
          <div className="viewer-meta">
            <p className="muted">{song.artistName}</p>
            {song.bpm !== undefined && <span className="bpm-pill">{`${song.bpm} BPM`}</span>}
          </div>
          {canEditBpm && (
            <ManageMenu
              keyName={selected?.key ?? null}
              open={menuOpen}
              onOpenChange={setMenuOpen}
              disabled={panelOpen}
              canManage={admin}
              canEditBpm={canEditBpm}
              hasBpm={song.bpm !== undefined}
              onSelect={startManage}
            />
          )}
          <KeyChips
            songId={song.id}
            title={song.title}
            keys={allArrangements.length > 0 ? allArrangements.map((a) => a.key) : song.keys}
            selected={selected?.key}
            extraQuery={setlist.extraQuery}
            replace
          />
        </header>
        {metaSaved && (
          <p role="status" className="notice">
            Dados atualizados.
          </p>
        )}
        {bpmSaved && (
          <p role="status" className="notice">
            {bpmSaved === 'saved' ? 'BPM salvo.' : 'BPM removido.'}
          </p>
        )}
        {notice && notice.key === keyFromSlug(tomSlug ?? '') && (
          <p role="status" className="notice">
            Esse tom já tinha sido salvo. Abrimos o existente.
          </p>
        )}
        <SetlistNotices setlist={setlist} songId={songId} />
        {shareError !== null && shareError === shareTarget && (
          <p role="alert" className="error">
            Não foi possível compartilhar. Tente de novo.
          </p>
        )}
        {arrStatus === 'error' || current?.status === 'error' ? (
          <p role="alert" className="error">
            Não foi possível abrir o PDF.
          </p>
        ) : arrStatus === 'ready' && !selected ? (
          <p className="status">Esta música ainda não tem PDF.</p>
        ) : selectedText ? (
          <TextArrangementView text={selectedText.text} title={song.title} />
        ) : current?.status === 'ready' ? (
          <>
            {previewFailed === path && (
              <p role="alert" className="error">
                Não foi possível mostrar a prévia.
              </p>
            )}
            <PdfFrame>
              <PdfPages
                doc={current.doc}
                overlays={panelOpen ? ops : NO_OVERLAYS}
                onPreviewError={onPreviewError}
              />
            </PdfFrame>
          </>
        ) : (
          <CifraLoader />
        )}
        <div className="viewer-bar" ref={barRef}>
          {setlist.nav && (
            <SetlistBar nav={setlist.nav} onGo={setlist.go} backHref={setlist.backHref} />
          )}
          {canShare && (
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Compartilhar"
              title="Compartilhar"
              aria-busy={sharing || undefined}
              onClick={() => void share()}
              disabled={(!selectedText && current?.status !== 'ready') || sharing}
            >
              <WhatsAppIcon />
            </button>
          )}
          {song.bpm !== undefined && (
            <MetronomeControl songId={song.id} title={song.title} bpm={song.bpm} />
          )}
          <PadControl keyName={selected?.key ?? null} owner={padOwner} />
          {canChange && !selectedText && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!source || managing}
              aria-describedby={!source ? 'no-source' : undefined}
              onClick={() => {
                if (managing) return;
                setNotice(null);
                setPanelOpen(true);
              }}
            >
              Mudar tom
            </button>
          )}
          {canChange && !selectedText && arrStatus === 'ready' && !source && (
            <p id="no-source" className="muted">
              Não há PDF feito à mão para transpor.
            </p>
          )}
        </div>
      </div>
      {manage?.action === 'edit' && (
        <EditSongDialog
          title={song.title}
          artistName={song.artistName}
          busy={manage.busy}
          error={manage.error}
          artists={artistNames}
          onSave={(value) => void saveMeta(value)}
          onCancel={closeManage}
        />
      )}
      {manage?.action === 'delete-key' && manage.key && (
        <ConfirmDialog
          title={`Apagar tom ${manage.key}`}
          confirmLabel="Apagar tom"
          busy={manage.busy}
          error={manage.error}
          onConfirm={() => void deleteKey()}
          onCancel={closeManage}
        >
          {`Apagar o tom ${manage.key} de “${song.title}”? O PDF será removido.`}
        </ConfirmDialog>
      )}
      {manage?.action === 'edit-bpm' && (
        <BpmSheet
          current={song.bpm ?? null}
          busy={manage.busy}
          error={manage.error}
          onSave={(value) => void saveBpm(value)}
          onCancel={closeManage}
        />
      )}
      {manage?.action === 'delete-song' && (
        <ConfirmDialog
          title="Apagar música"
          confirmLabel="Apagar música"
          busy={manage.busy}
          error={manage.error}
          onConfirm={() => void deleteWholeSong()}
          onCancel={closeManage}
        >
          {`Isto apaga “${song.title}” e todos os tons, com os PDFs. Não dá para desfazer.`}
        </ConfirmDialog>
      )}
      {panelOpen && source && (
        <KeyPanel
          sourceKey={source.key}
          savedKeys={savedKeys}
          target={target}
          onTarget={setTarget}
          onCancel={closePanel}
          onConfirm={() => void confirm()}
          collisions={collisions}
          keyCollision={keyCollision}
          suspects={suspects}
          busy={busy}
          layout={wide ? 'side' : 'sheet'}
          onSheetHeight={setSheetHeight}
          preparing={preparing}
          error={generateError ?? prepareError}
          unavailable={writerMode === 'rewrite'}
        />
      )}
    </section>
  );
}
