import { artistIdFromName, normalizeText, type KeyName } from '@cifras/chords';
import type { CatalogApi } from '../catalog/catalogApi';
import { decideUpload, type UploadDecision } from './decideUpload';

/** Parte pura do lookup de UploadPage (D27). Lança em erro de API; quem chama traduz. */
export async function lookupUpload(
  api: Pick<CatalogApi, 'findSong' | 'getArrangement'>,
  input: { title: string; artist: string; key: KeyName },
): Promise<{ decision: UploadDecision; songId: string | null }> {
  const song = await api.findSong(normalizeText(input.title), artistIdFromName(input.artist));
  const arrangement = song ? await api.getArrangement(song.id, input.key) : null;
  return {
    decision: decideUpload(song ? { song, arrangement } : null),
    songId: song?.id ?? null,
  };
}
