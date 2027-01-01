import { cifraTextStats } from '@cifras/chords';
import { ArrangementExistsError, type CatalogApi } from '../../catalog/catalogApi';
import { MAX_ARRANGEMENT_TEXT_CHARS } from '../../catalog/textArrangement';
import { parseStoredText } from '../../viewer/textCifra';
import { lookupUpload } from '../lookupUpload';

export interface SaveInput {
  title: string;
  artist: string;
  keyName: string;
  text: string;
}

export type SaveOutcome =
  | { status: 'saved'; songId: string; key: string }
  | { status: 'blocked' }
  | { status: 'invalid'; message: string }
  | { status: 'conflict' }
  | { status: 'failed' };

/** Mensagens de D26 para o texto recusado antes de qualquer gravação. */
const INVALID: Record<'empty' | 'too-long' | 'no-chords', string> = {
  empty: 'A página veio sem letra nem acordes.',
  'too-long': 'O texto importado passou de 20.000 caracteres; edite antes de salvar.',
  'no-chords': 'Não há cifra com acordes nessa página.',
};

const errorCode = (error: unknown): unknown =>
  typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;

/**
 * Grava o texto importado (§4 "Salvar"): prepara o texto, consulta a decisão e grava no caminho
 * da decisão. `blocked` não grava nada. Erros de concorrência viram `conflict`; o resto, `failed`.
 */
export async function saveCifraClubText(api: CatalogApi, input: SaveInput): Promise<SaveOutcome> {
  // Mesmas checagens de prepareTextArrangement, mas a contagem de acordes e a letra só do corpo:
  // o cabeçalho (Tom:/Capotraste:) não é acorde nem letra.
  const text = input.text.replace(/\r\n/g, '\n').trimEnd();
  if (text.trim() === '') return { status: 'invalid', message: INVALID.empty };
  if ([...text].length > MAX_ARRANGEMENT_TEXT_CHARS) {
    return { status: 'invalid', message: INVALID['too-long'] };
  }
  const body = parseStoredText(text)
    .lines.map((l) => l.text)
    .join('\n');
  const { chordCount, lyrics } = cifraTextStats(body);
  if (chordCount < 1) return { status: 'invalid', message: INVALID['no-chords'] };

  const title = input.title.trim();
  const artist = input.artist.trim();
  const key = input.keyName;

  let lookup: Awaited<ReturnType<typeof lookupUpload>>;
  try {
    lookup = await lookupUpload(api, { title, artist, key });
  } catch {
    return { status: 'failed' };
  }
  const { decision, songId } = lookup;
  if (decision === 'blocked') return { status: 'blocked' };

  const arrangement = { key, text, chordCount };
  try {
    if (decision === 'new-song') {
      const newId = api.newSongId();
      await api.createSongWithTextArrangement({
        ...arrangement,
        songId: newId,
        title,
        artistName: artist,
        lyrics,
      });
      return { status: 'saved', songId: newId, key };
    }
    if (decision === 'add-key') {
      await api.addTextArrangement(songId!, { ...arrangement, lyrics });
      return { status: 'saved', songId: songId!, key };
    }
    await api.replaceTextArrangement(songId!, arrangement);
    return { status: 'saved', songId: songId!, key };
  } catch (error) {
    if (error instanceof ArrangementExistsError) return { status: 'conflict' };
    const code = errorCode(error);
    if (decision === 'replace-generated' && code === 'functions/failed-precondition') {
      return { status: 'conflict' };
    }
    if (decision === 'add-key' && code === 'permission-denied') {
      // Segundo membro no mesmo tom: as regras negam o create (igual a saveUpload).
      const existing = await api.getArrangement(songId!, key).catch(() => null);
      if (existing) return { status: 'conflict' };
    }
    return { status: 'failed' };
  }
}
