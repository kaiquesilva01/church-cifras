import {
  artistIdFromName,
  compareKeys,
  isValidBpm,
  keySlug,
  normalizeText,
  type KeyName,
} from '@cifras/chords';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import { MAX_LYRICS_CHARS } from './lyricsLimits';
import type {
  ArrangementRef,
  ArrangementSummary,
  NewArrangementInput,
  NewGeneratedArrangementInput,
  NewSongInput,
  NewSongWithTextInput,
  NewTextArrangementInput,
  SongSummary,
  UploadPlan,
} from './types';

export interface CatalogApi {
  subscribeSongs(cb: (songs: SongSummary[]) => void, onError: (e: unknown) => void): () => void;
  subscribeArrangements(
    songId: string,
    cb: (arrangements: ArrangementSummary[]) => void,
    onError?: (e: unknown) => void,
  ): () => void;
  /** Assina `songLyrics` (texto por música); ignora docs sem `text` string não vazio. */
  subscribeLyrics(
    cb: (lyrics: Map<string, string>) => void,
    onError: (e: unknown) => void,
  ): () => void;
  findSong(titleNormalized: string, artistId: string): Promise<SongSummary | null>;
  /** Lê um tom: PDF (`storagePath`) ou texto (`writer: 'text'`, sem caminho). */
  getArrangement(songId: string, key: KeyName): Promise<ArrangementRef | null>;
  /** Reserva o id de uma música nova (o arquivo precisa dele antes do batch). */
  newSongId(): string;
  uploadPdf(songId: string, key: KeyName, file: Blob): Promise<string>;
  /** Descarta um PDF órfão que o próprio usuário enviou (via callable `discardUpload`). */
  deleteFile(path: string): Promise<void>;
  createSongWithArrangement(input: NewSongInput): Promise<string>;
  addArrangement(songId: string, input: NewArrangementInput): Promise<void>;
  /** Grava música nova com arranjo de texto e, se houver, a letra (mesma batch). */
  createSongWithTextArrangement(input: NewSongWithTextInput): Promise<string>;
  /** Grava arranjo de texto em música existente; grava `songLyrics` só se ainda não existir. */
  addTextArrangement(songId: string, input: NewTextArrangementInput): Promise<void>;
  replaceArrangement(
    songId: string,
    key: KeyName,
    storagePath: string,
    chordCount: number,
  ): Promise<void>;
  /** Troca um tom gerado (writer overlay) por um arranjo de texto feito à mão (callable `replaceArrangementText`). */
  replaceTextArrangement(
    songId: string,
    input: Omit<NewTextArrangementInput, 'lyrics'>,
  ): Promise<void>;
  /** Admin: corrige título/cantor (callable `updateSongMeta`); não altera PDFs. */
  updateSongMeta(songId: string, input: { title: string; artistName: string }): Promise<void>;
  /** Admin de ministério ou da app: grava o BPM (40 a 220); `null` apaga (callable `updateSongBpm`). */
  updateSongBpm(songId: string, bpm: number | null): Promise<void>;
  /** Admin: apaga um tom e o PDF (callable `deleteArrangement`). */
  deleteArrangement(songId: string, key: KeyName): Promise<void>;
  /** Admin: apaga a música com todos os tons (callable `deleteSong`). */
  deleteSong(songId: string): Promise<void>;
  /** Cria um tom gerado (writer overlay); as regras exigem o tom de origem feito à mão. */
  createGeneratedArrangement(songId: string, input: NewGeneratedArrangementInput): Promise<void>;
  getPdfUrl(storagePath: string): Promise<string>;
  /** Baixa o PDF via getBlob (SDK autenticado, sem CORS de URL assinada). */
  getPdfBytes(storagePath: string): Promise<Uint8Array>;
}

function toKeys(value: unknown): KeyName[] {
  return Array.isArray(value) ? ([...value] as KeyName[]).sort(compareKeys) : [];
}

export function toSongSummary(id: string, data: Record<string, unknown>): SongSummary {
  return {
    id,
    title: String(data.title ?? ''),
    titleNormalized: String(data.titleNormalized ?? ''),
    artistId: String(data.artistId ?? ''),
    artistName: String(data.artistName ?? ''),
    keys: toKeys(data.keys),
    handmadeKeys: toKeys(data.handmadeKeys),
    ...(data.handmadePdfKeys !== undefined
      ? { handmadePdfKeys: toKeys(data.handmadePdfKeys) }
      : {}),
    ...(isValidBpm(data.bpm) ? { bpm: data.bpm } : {}),
  };
}

/**
 * Leitura única de um documento de arranjo (`toArrangement` e `getArrangement`).
 * `writer` do documento vale se for conhecido; sem `writer`, documento antigo com
 * `storagePath` vira `upload`. Sem caminho e sem texto, o documento é descartado.
 */
export function readArrangement(data: Record<string, unknown>): ArrangementSummary | null {
  const { source, key, writer: rawWriter } = data;
  if (source !== 'generated' && source !== 'handmade') return null;
  if (typeof key !== 'string') return null;
  const base = {
    key: key as KeyName,
    source,
    derivedFromKey:
      typeof data.derivedFromKey === 'string' ? (data.derivedFromKey as KeyName) : null,
    collisions: typeof data.collisions === 'number' ? data.collisions : 0,
  } as const;

  const storagePath = data.storagePath;
  const hasPath = typeof storagePath === 'string' && storagePath !== '';
  const writer = rawWriter === undefined ? (hasPath ? 'upload' : undefined) : rawWriter;

  if (writer === 'text') {
    const text = data.text;
    // Texto é sempre feito à mão (D1): gerado com writer text não existe, e as Rules negam.
    if (source !== 'handmade' || typeof text !== 'string' || text === '') return null;
    return { ...base, source, writer, text };
  }
  if ((writer === 'upload' || writer === 'overlay') && hasPath) {
    return { ...base, writer, storagePath };
  }
  return null;
}

function newFileId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

export class ArrangementExistsError extends Error {
  constructor() {
    super('Esse tom acabou de ser salvo por outra pessoa.');
    this.name = 'ArrangementExistsError';
  }
}

const errorCode = (error: unknown): unknown =>
  typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;

export function createCatalogApi({
  auth,
  db,
  loadStorage,
  loadFunctions,
}: FirebaseServices): CatalogApi {
  const call = async <Req, Res = unknown>(name: string, data: Req): Promise<Res> => {
    const [{ httpsCallable }, functions] = await Promise.all([
      import('firebase/functions'),
      loadFunctions(),
    ]);
    return (await httpsCallable<Req, Res>(functions, name)(data)).data;
  };
  const storageRef = async (path: string) => {
    const [{ ref }, storage] = await Promise.all([import('firebase/storage'), loadStorage()]);
    return ref(storage, path);
  };

  const textArrangementData = (input: NewTextArrangementInput, createdBy: string) => ({
    key: input.key,
    source: 'handmade',
    derivedFromKey: null,
    writer: 'text',
    text: input.text,
    chordCount: input.chordCount,
    collisions: 0,
    createdBy,
    createdAt: serverTimestamp(),
  });

  const uid = (): string => {
    const id = auth.currentUser?.uid;
    if (!id) throw new Error('Usuário não autenticado');
    return id;
  };

  const arrangementData = (input: NewArrangementInput, createdBy: string) => ({
    key: input.key,
    storagePath: input.storagePath,
    source: 'handmade',
    derivedFromKey: null,
    writer: 'upload',
    chordCount: input.chordCount,
    collisions: 0,
    createdBy,
    createdAt: serverTimestamp(),
  });

  return {
    subscribeSongs: (cb, onError) =>
      onSnapshot(
        collection(db, 'songs'),
        (snap) => cb(snap.docs.map((d) => toSongSummary(d.id, d.data()))),
        onError,
      ),
    subscribeArrangements: (songId, cb, onError) =>
      onSnapshot(
        collection(doc(db, 'songs', songId), 'arrangements'),
        (snap) =>
          cb(
            snap.docs
              .map((d) => readArrangement(d.data()))
              .filter((a): a is ArrangementSummary => a !== null)
              .sort((a, b) => compareKeys(a.key, b.key)),
          ),
        onError,
      ),
    subscribeLyrics: (cb, onError) =>
      onSnapshot(
        collection(db, 'songLyrics'),
        (snap) => {
          const lyrics = new Map<string, string>();
          for (const d of snap.docs) {
            const text: unknown = d.data().text;
            if (typeof text === 'string' && text !== '') lyrics.set(d.id, text);
          }
          cb(lyrics);
        },
        onError,
      ),
    findSong: async (titleNormalized, artistId) => {
      const snap = await getDocs(
        query(
          collection(db, 'songs'),
          where('titleNormalized', '==', titleNormalized),
          where('artistId', '==', artistId),
          limit(1),
        ),
      );
      const first = snap.docs[0];
      return first ? toSongSummary(first.id, first.data()) : null;
    },
    getArrangement: async (songId, key) => {
      const snap = await getDoc(doc(db, 'songs', songId, 'arrangements', keySlug(key)));
      if (!snap.exists()) return null;
      return readArrangement(snap.data());
    },
    newSongId: () => doc(collection(db, 'songs')).id,
    uploadPdf: async (songId, key, file) => {
      const path = `songs/${songId}/${keySlug(key)}-${newFileId()}.pdf`;
      const { uploadBytes } = await import('firebase/storage');
      await uploadBytes(await storageRef(path), file, {
        contentType: 'application/pdf',
        cacheControl: 'public, max-age=31536000, immutable',
        customMetadata: { uploadedBy: uid() },
      });
      return path;
    },
    deleteFile: async (path) => {
      await call('discardUpload', { storagePath: path });
    },
    createSongWithArrangement: async (input) => {
      const createdBy = uid();
      const songRef = doc(db, 'songs', input.songId);
      const batch = writeBatch(db);
      batch.set(songRef, {
        title: input.title,
        titleNormalized: normalizeText(input.title),
        artistId: artistIdFromName(input.artistName),
        artistName: input.artistName,
        keys: [],
        handmadeKeys: [],
        createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(songRef, 'arrangements', keySlug(input.key)),
        arrangementData(input, createdBy),
      );
      if (input.lyrics.trim() !== '') {
        batch.set(doc(db, 'songLyrics', input.songId), {
          text: input.lyrics.slice(0, MAX_LYRICS_CHARS),
          createdBy,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return songRef.id;
    },
    createSongWithTextArrangement: async (input) => {
      const createdBy = uid();
      const songRef = doc(db, 'songs', input.songId);
      const batch = writeBatch(db);
      batch.set(songRef, {
        title: input.title,
        titleNormalized: normalizeText(input.title),
        artistId: artistIdFromName(input.artistName),
        artistName: input.artistName,
        keys: [],
        handmadeKeys: [],
        createdBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        doc(songRef, 'arrangements', keySlug(input.key)),
        textArrangementData(input, createdBy),
      );
      if (input.lyrics.trim() !== '') {
        batch.set(doc(db, 'songLyrics', input.songId), {
          text: input.lyrics,
          createdBy,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return songRef.id;
    },
    addTextArrangement: async (songId, input) => {
      const createdBy = uid();
      // songLyrics é create-only: só grava a letra se a música ainda não tem uma (vinda de PDF, por exemplo).
      const lyricsMissing =
        input.lyrics.trim() !== '' && !(await getDoc(doc(db, 'songLyrics', songId))).exists();
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'songs', songId, 'arrangements', keySlug(input.key)),
        textArrangementData(input, createdBy),
      );
      if (lyricsMissing) {
        batch.set(doc(db, 'songLyrics', songId), {
          text: input.lyrics,
          createdBy,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    },
    addArrangement: async (songId, input) => {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'songs', songId, 'arrangements', keySlug(input.key)),
        arrangementData(input, uid()),
      );
      await batch.commit();
    },
    replaceArrangement: async (songId, key, storagePath, chordCount) => {
      await call('replaceArrangement', { songId, key, storagePath, chordCount });
    },
    replaceTextArrangement: async (songId, input) => {
      await call('replaceArrangementText', {
        songId,
        key: input.key,
        text: input.text,
        chordCount: input.chordCount,
      });
    },
    updateSongMeta: async (songId, { title, artistName }) => {
      await call('updateSongMeta', { songId, title, artistName });
    },
    updateSongBpm: async (songId, bpm) => {
      await call('updateSongBpm', { songId, bpm });
    },
    deleteArrangement: async (songId, key) => {
      await call('deleteArrangement', { songId, key });
    },
    deleteSong: async (songId) => {
      await call('deleteSong', { songId });
    },
    createGeneratedArrangement: async (songId, input) => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'songs', songId, 'arrangements', keySlug(input.key)), {
        key: input.key,
        storagePath: input.storagePath,
        source: 'generated',
        derivedFromKey: input.derivedFromKey,
        writer: 'overlay',
        chordCount: input.chordCount,
        collisions: input.collisions,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    },
    getPdfUrl: async (storagePath) => {
      const { getDownloadURL } = await import('firebase/storage');
      return getDownloadURL(await storageRef(storagePath));
    },
    getPdfBytes: async (storagePath) => {
      const { getBlob } = await import('firebase/storage');
      return new Uint8Array(await (await getBlob(await storageRef(storagePath))).arrayBuffer());
    },
  };
}

export async function saveUpload(
  api: CatalogApi,
  plan: UploadPlan,
): Promise<{ songId: string; key: KeyName }> {
  const songId = plan.action === 'new-song' ? api.newSongId() : plan.songId;
  const storagePath = await api.uploadPdf(songId, plan.key, plan.file);
  try {
    if (plan.action === 'new-song') {
      await api.createSongWithArrangement({
        songId,
        title: plan.title,
        artistName: plan.artistName,
        key: plan.key,
        storagePath,
        chordCount: plan.chordCount,
        lyrics: plan.lyrics,
      });
    } else if (plan.action === 'add-key') {
      await api.addArrangement(songId, {
        key: plan.key,
        storagePath,
        chordCount: plan.chordCount,
      });
    } else {
      await api.replaceArrangement(songId, plan.key, storagePath, plan.chordCount);
    }
    return { songId, key: plan.key };
  } catch (error) {
    await api.deleteFile(storagePath).catch(() => undefined);
    const code = errorCode(error);
    if (plan.action === 'replace-generated') {
      if (code === 'functions/failed-precondition') throw new ArrangementExistsError();
    } else if (code === 'permission-denied') {
      // Segundo membro no mesmo tom: o create do arrangement é negado pelas regras.
      const existing = await api.getArrangement(songId, plan.key).catch(() => null);
      if (existing) throw new ArrangementExistsError();
    }
    throw error;
  }
}
