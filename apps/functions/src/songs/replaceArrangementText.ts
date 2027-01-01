import { keySlug, parseKey, type KeyName } from '@cifras/chords';
import { HttpsError } from 'firebase-functions/v2/https';
import type { ReplaceDeps } from './replaceArrangement';

// Mesmo limite do cliente (apps/web/src/catalog/textArrangement.ts: MAX_ARRANGEMENT_TEXT_CHARS).
const MAX_TEXT_CHARS = 20_000;

export type ReplaceTextDeps = Pick<ReplaceDeps, 'replaceIfGenerated' | 'deleteFile' | 'now'>;

export type ReplaceTextInput = {
  uid: string;
  songId: unknown;
  key: unknown;
  text: unknown;
  chordCount: unknown;
};

// Troca um tom gerado (PDF de overlay) por um arranjo de texto feito à mão (D10).
export async function replaceArrangementText(
  deps: ReplaceTextDeps,
  input: ReplaceTextInput,
): Promise<{ songId: string; key: KeyName }> {
  const { uid, songId, key, text, chordCount } = input;
  if (typeof songId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(songId)) {
    throw new HttpsError('invalid-argument', 'Invalid song.');
  }
  const parsed = typeof key === 'string' ? parseKey(key) : null;
  if (!parsed || parsed.name !== key) {
    throw new HttpsError('invalid-argument', 'Invalid key.');
  }
  if (typeof text !== 'string' || text.length < 1 || [...text].length > MAX_TEXT_CHARS) {
    throw new HttpsError('invalid-argument', 'Invalid text.');
  }
  if (typeof chordCount !== 'number' || !Number.isInteger(chordCount) || chordCount < 1) {
    throw new HttpsError('invalid-argument', 'Invalid chord count.');
  }
  const slug = keySlug(parsed.name);

  const result = await deps.replaceIfGenerated(songId, slug, {
    key: parsed.name,
    source: 'handmade',
    derivedFromKey: null,
    writer: 'text',
    text,
    chordCount,
    collisions: 0,
    createdBy: uid,
    createdAt: deps.now(),
  });
  if (result === 'missing') throw new HttpsError('not-found', 'Arrangement not found.');
  if (result === 'handmade' || result === 'same-file') {
    throw new HttpsError('failed-precondition', 'Handmade arrangement cannot be replaced.');
  }
  try {
    await deps.deleteFile(result.previousPath);
  } catch (error) {
    console.error('Failed to delete replaced arrangement file', result.previousPath, error);
  }
  return { songId, key: parsed.name };
}
