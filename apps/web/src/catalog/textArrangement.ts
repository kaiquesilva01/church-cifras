import { cifraTextStats } from '@cifras/chords';

/** Teto de caracteres do texto de arranjo (igual ao de songLyrics; as Rules usam o mesmo número). */
export const MAX_ARRANGEMENT_TEXT_CHARS = 20_000;

export type PreparedText =
  | { ok: true; text: string; chordCount: number; lyrics: string }
  | { ok: false; reason: 'empty' | 'too-long' | 'no-chords' };

/**
 * Normaliza (CRLF → LF, sem espaços no fim do texto), recusa vazio, longo demais ou sem acorde;
 * calcula chordCount e a letra. Nunca corta.
 */
export function prepareTextArrangement(raw: string): PreparedText {
  const text = raw.replace(/\r\n/g, '\n').trimEnd();
  if (text.trim() === '') return { ok: false, reason: 'empty' };
  if ([...text].length > MAX_ARRANGEMENT_TEXT_CHARS) return { ok: false, reason: 'too-long' };
  const { chordCount, lyrics } = cifraTextStats(text);
  if (chordCount < 1) return { ok: false, reason: 'no-chords' };
  return { ok: true, text, chordCount, lyrics };
}
