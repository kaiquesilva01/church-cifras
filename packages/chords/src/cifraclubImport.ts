import { removeCapo, resolveShapeKey } from './cifraclubCapo';
import type { ShapeKeyResult } from './cifraclubCapo';
import type { ClassifiedLine } from './cifraclubLines';
import type { Key } from './keys';

export interface ComposeInput {
  /** CifraClubText.tone (cabeçalho como veio; null sem tom). */
  tone: string | null;
  /** CifraClubText.key (raiz do tom do cabeçalho). */
  key: Key | null;
  /** CifraClubText.capo (null sem linha de capotraste). */
  capo: string | null;
  /** Linhas do corpo, já com colapso: collapseRepeats(formatCifraClub(...).lines).lines. */
  lines: ClassifiedLine[];
  /** Toggle "manter" (true) ou "remover" (false). Ignorado quando não há como remover. */
  keepCapo: boolean;
}

export interface ComposeResult {
  /** Vai para o campo Tom: tom das formas (manter) ou soante (remover). null se não há como saber. */
  key: Key | null;
  /** Texto completo a gravar (D6). */
  text: string;
  /** false: sem capotraste, capotraste não reconhecido ou sem tom das formas. O toggle fica desabilitado. */
  capoRemovable: boolean;
  /** true: o tom das formas veio do cabeçalho (resolveShapeKey.assumed). false também sem capotraste (D23). */
  shapeAssumed: boolean;
  /** Semitons aplicados (0 quando mantido ou sem capotraste). */
  semitones: number;
}

// Partes não vazias unidas por linha em branco (igual a formatCifraClub, cifraclub.ts).
function juntar(a: string, b: string): string {
  return [a, b].filter((p) => p !== '').join('\n\n');
}

function cabecalho(tone: string | null, capo: string | null): string {
  const head: string[] = [];
  if (tone !== null) head.push(`Tom: ${tone}`);
  if (capo !== null) head.push(`Capotraste: ${capo}`);
  return head.join('\n');
}

export function composeCifraText(input: ComposeInput): ComposeResult {
  const { tone, key, capo, lines } = input;
  const corpo = lines.map((l) => l.text).join('\n');

  // Sem capotraste: o tom do cabeçalho vale (D23), e o texto fica como veio.
  if (capo === null) {
    return {
      key,
      text: juntar(cabecalho(tone, null), corpo),
      capoRemovable: false,
      shapeAssumed: false,
      semitones: 0,
    };
  }

  const shape: ShapeKeyResult | null = resolveShapeKey(tone, key);
  const removed =
    shape && !input.keepCapo ? removeCapo({ capo, shapeKey: shape.shapeKey, lines }) : null;

  if (shape && removed) {
    return {
      key: removed.key,
      text: juntar(`Tom: ${removed.key.name}`, removed.text),
      capoRemovable: true,
      shapeAssumed: shape.assumed,
      semitones: removed.semitones,
    };
  }

  // Manter, capotraste não reconhecido ou sem tom das formas.
  return {
    key: shape?.shapeKey ?? null,
    text: juntar(cabecalho(tone, capo), corpo),
    capoRemovable: shape !== null && removeCapo({ capo, shapeKey: shape.shapeKey, lines }) !== null,
    shapeAssumed: shape?.assumed ?? false,
    semitones: 0,
  };
}
