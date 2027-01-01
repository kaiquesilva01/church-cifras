import { classifyBody, type ClassifiedLine } from '@cifras/chords';
import type { TextCifra } from '@cifras/overlay';

const TONE = /^Tom:\s*(.*)$/;
const CAPO = /^Capotraste:\s*(.*)$/;

/** Lê o texto gravado: `Tom:`/`Capotraste:` no início (se houver), depois o corpo (classifyBody). */
export function parseStoredText(text: string): {
  tone: string | null;
  capo: string | null;
  lines: ClassifiedLine[];
} {
  const raw = text.split('\n');
  let tone: string | null = null;
  let capo: string | null = null;
  let start = 0;
  for (; start < raw.length; start++) {
    const line = raw[start]!.trim();
    const toneMatch = TONE.exec(line);
    const capoMatch = CAPO.exec(line);
    if (toneMatch && tone === null) tone = toneMatch[1]!.trim();
    else if (capoMatch && capo === null) capo = capoMatch[1]!.trim();
    else break;
  }
  return { tone, capo, lines: classifyBody(raw.slice(start)) };
}

export function storedTextToCifra(title: string, text: string): TextCifra {
  const { tone, capo, lines } = parseStoredText(text);
  return { title, tone, capo, lines };
}
