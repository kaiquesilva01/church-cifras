import type { KeyName } from '@cifras/chords';

export interface SongSummary {
  id: string;
  title: string;
  titleNormalized: string;
  artistId: string;
  artistName: string;
  keys: KeyName[];
  handmadeKeys: KeyName[];
  /** Tons feitos à mão que são PDF (não texto). Ausente em música antiga: use handmadeKeys. */
  handmadePdfKeys?: KeyName[];
  /** BPM (inteiro de 40 a 220), quando a música tem. Ausente se nunca foi marcado ou o valor gravado é inválido. */
  bpm?: number;
}

interface ArrangementBase {
  key: KeyName;
  source: 'handmade' | 'generated';
  derivedFromKey: KeyName | null;
  collisions: number;
}

/** Arranjo com PDF no Storage. `writer: 'upload'` é feito à mão; `'overlay'` é gerado. */
export interface PdfArrangementSummary extends ArrangementBase {
  writer: 'upload' | 'overlay';
  storagePath: string;
}

/** Arranjo em texto (#214): feito à mão, sem PDF. */
export interface TextArrangementSummary extends ArrangementBase {
  source: 'handmade';
  writer: 'text';
  text: string;
}

export type ArrangementSummary = PdfArrangementSummary | TextArrangementSummary;

/** Guarda: `true` só para arranjo com PDF. Use antes de ler `storagePath`. */
export function isPdfArrangement<T extends ArrangementSummary>(
  a: T,
): a is Extract<T, PdfArrangementSummary> {
  return a.writer !== 'text';
}

/** Resposta de `getArrangement`: texto não tem `storagePath`. */
export type ArrangementRef =
  | Pick<PdfArrangementSummary, 'source' | 'writer' | 'storagePath'>
  | Pick<TextArrangementSummary, 'source' | 'writer'>;

export interface ArtistSummary {
  id: string;
  name: string;
  songCount: number;
}

export interface NewArrangementInput {
  key: KeyName;
  storagePath: string;
  chordCount: number;
}

export interface NewGeneratedArrangementInput extends NewArrangementInput {
  /** Tom feito à mão de onde o PDF foi gerado. */
  derivedFromKey: KeyName;
  collisions: number;
  createdBy: string;
}

export interface NewSongInput extends NewArrangementInput {
  /** Id reservado com `newSongId()`; o arquivo já foi enviado para `songs/{songId}/`. */
  songId: string;
  title: string;
  artistName: string;
  /** Letra lida do PDF; vazia não grava `songLyrics`. */
  lyrics: string;
}

/** Arranjo de texto (#214) a gravar; `text` já passou por `prepareTextArrangement`. */
export interface NewTextArrangementInput {
  key: KeyName;
  text: string;
  chordCount: number;
  /** Letra do próprio texto; vazia não grava `songLyrics`. */
  lyrics: string;
}

export interface NewSongWithTextInput extends NewTextArrangementInput {
  /** Id reservado com `newSongId()`. */
  songId: string;
  title: string;
  artistName: string;
}

export type UploadPlan = {
  file: Blob;
  key: KeyName;
  chordCount: number;
} & (
  | { action: 'new-song'; title: string; artistName: string; lyrics: string }
  | { action: 'add-key'; songId: string }
  | { action: 'replace-generated'; songId: string }
);
