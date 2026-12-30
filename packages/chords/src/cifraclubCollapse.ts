import type { ClassifiedLine } from './cifraclubLines';

/** Um colapso feito: as repetições seguidas de uma estrofe viraram um bloco e um marcador. */
export interface StropheCollapse {
  /** Índice em `lines` (colapsado) da primeira linha do bloco. */
  at: number;
  /** Quantas vezes a estrofe aparecia seguida (>= 2). O marcador gerado é `(${times}x)`. */
  times: number;
  /** Índice em `original` da primeira linha do grupo repetido. */
  originalStart: number;
  /** Quantas linhas o grupo ocupa em `original`: as repetições, com as linhas em branco entre elas. */
  originalLength: number;
}

export interface CollapseResult {
  /** Corpo com as estrofes repetidas colapsadas: a versão a exibir e salvar. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo (sem cabeçalho Tom/Capotraste). */
  text: string;
  /** Corpo como entrou, sem alteração: é o texto original para ver ou restaurar. */
  original: ClassifiedLine[];
  /** `original` como texto do corpo. */
  originalText: string;
  /** Um item por colapso; vazio quando nada foi colapsado. */
  collapses: StropheCollapse[];
}

const copy = (line: ClassifiedLine): ClassifiedLine => ({ ...line });

// Estrofe: linhas seguidas que não são branco nem seção. Branco e seção separam estrofes.
function isStrophe(line: ClassifiedLine | undefined): boolean {
  return line !== undefined && line.kind !== 'blank' && line.kind !== 'section';
}

// Mesmas linhas, na mesma ordem, com o mesmo texto, tipo e marca de ambiguidade.
function sameStrophe(a: ClassifiedLine[], b: ClassifiedLine[]): boolean {
  return (
    a.length === b.length &&
    a.every((line, k) => {
      const other = b[k];
      return (
        other !== undefined &&
        line.text === other.text &&
        line.kind === other.kind &&
        line.ambiguous === other.ambiguous
      );
    })
  );
}

// Início da próxima repetição de `strophe` depois de `end` (só linhas em branco no meio), ou -1.
// Se a estrofe repetida é só o começo de uma estrofe maior, não é repetição.
function nextRepeat(original: ClassifiedLine[], end: number, strophe: ClassifiedLine[]): number {
  let start = end;
  while (original[start]?.kind === 'blank') start += 1;
  const tail = start + strophe.length;
  if (!sameStrophe(strophe, original.slice(start, tail))) return -1;
  return isStrophe(original[tail]) ? -1 : start;
}

export function collapseRepeats(lines: ClassifiedLine[]): CollapseResult {
  const original = lines.map(copy);
  const out: ClassifiedLine[] = [];
  const collapses: StropheCollapse[] = [];
  let i = 0;
  while (i < original.length) {
    if (!isStrophe(original[i])) {
      out.push(copy(original[i]!));
      i += 1;
      continue;
    }
    let len = 1;
    while (isStrophe(original[i + len])) len += 1;
    const strophe = original.slice(i, i + len);

    let end = i + len;
    let times = 1;
    let next = nextRepeat(original, end, strophe);
    while (next !== -1) {
      times += 1;
      end = next + len;
      next = nextRepeat(original, end, strophe);
    }

    // Bloco só de rótulos (ex.: `(2x)`) não é estrofe: fica como está.
    const labelOnly = strophe.every((line) => line.kind === 'label');
    if (times > 1 && !labelOnly) {
      collapses.push({ at: out.length, times, originalStart: i, originalLength: end - i });
      out.push(...strophe.map(copy), { kind: 'label', text: `(${times}x)`, ambiguous: false });
      i = end;
    } else {
      out.push(...strophe.map(copy));
      i += len;
    }
  }
  const joined = (ls: ClassifiedLine[]): string => ls.map((l) => l.text).join('\n');
  return {
    lines: out,
    text: joined(out),
    original,
    originalText: joined(original),
    collapses,
  };
}
