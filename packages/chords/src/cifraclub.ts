import { parseHeader } from './cifraclubHeader';
import type { HeaderWarning } from './cifraclubHeader';
import { classifyBody } from './cifraclubLines';
import type { ClassifiedLine } from './cifraclubLines';
import { htmlToText } from './cifraclubText';
import type { Key } from './keys';

export interface CifraClubInput {
  tone?: string | null;
  capo?: string | null;
  body: string;
}

export type CifraClubWarning = HeaderWarning | 'missing-body' | 'ambiguous-line';

export interface CifraClubText {
  text: string;
  tone: string | null;
  key: Key | null;
  capo: string | null;
  lines: ClassifiedLine[];
  warnings: CifraClubWarning[];
}

const BLANK: ClassifiedLine = { kind: 'blank', text: '', ambiguous: false };

// Seção sempre com uma linha em branco antes (exceto a primeira) e uma depois.
// Linhas em branco repetidas viram uma; sem branco no início nem no fim.
function assembleBody(classified: ClassifiedLine[]): ClassifiedLine[] {
  const out: ClassifiedLine[] = [];
  const blank = (): void => {
    if (out.length > 0 && out[out.length - 1]!.kind !== 'blank') out.push(BLANK);
  };
  for (const line of classified) {
    if (line.kind === 'blank') {
      blank();
    } else if (line.kind === 'section') {
      blank();
      out.push({ ...line, text: line.text.trim() }, BLANK);
    } else {
      out.push(line);
    }
  }
  while (out.length > 0 && out[out.length - 1]!.kind === 'blank') out.pop();
  return out;
}

export function formatCifraClub(input: CifraClubInput): CifraClubText {
  const header = parseHeader({ tone: input.tone, capo: input.capo });
  const lines = assembleBody(classifyBody(htmlToText(input.body).split('\n')));
  const bodyText = lines.map((l) => l.text).join('\n');

  const warnings: CifraClubWarning[] = [...header.warnings];
  if (bodyText === '') warnings.push('missing-body');
  if (lines.some((l) => l.ambiguous)) warnings.push('ambiguous-line');

  const head: string[] = [];
  if (header.tone !== null) head.push(`Tom: ${header.tone}`);
  if (header.capo !== null) head.push(`Capotraste: ${header.capo}`);
  const text = [head.join('\n'), bodyText].filter((p) => p !== '').join('\n\n');

  return {
    text,
    tone: header.tone,
    key: header.key,
    capo: header.capo,
    lines,
    warnings,
  };
}
