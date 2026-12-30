import { htmlToText } from './cifraclubText';
import { parseKey } from './keys';
import type { Key } from './keys';

export type HeaderWarning = 'missing-tone' | 'unknown-key';

export interface HeaderInput {
  tone?: string | null;
  capo?: string | null;
}

export interface HeaderResult {
  tone: string | null;
  key: Key | null;
  capo: string | null;
  warnings: HeaderWarning[];
}

// Raiz do tom no início: "Bb (com forma de G)" -> "Bb"; "Am" -> "Am".
const ROOT = /^[A-G][#b]?m?/;

function cleanField(value: string | null | undefined): string | null {
  const text = htmlToText(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text === '' ? null : text;
}

export function parseHeader(input: HeaderInput): HeaderResult {
  const tone = cleanField(input.tone);
  const capo = cleanField(input.capo);
  if (tone === null) return { tone, key: null, capo, warnings: ['missing-tone'] };
  const root = ROOT.exec(tone)?.[0];
  const key = root === undefined ? null : parseKey(root);
  return { tone, key, capo, warnings: key === null ? ['unknown-key'] : [] };
}
