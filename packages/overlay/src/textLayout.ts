import type { ClassifiedLine, LineKind } from '@cifras/chords';

/** Entrada do writer. `lines` vem de `formatCifraClub(...).lines` ou `collapseRepeats(...).lines`. */
export interface TextCifra {
  /** Título da música. Vazio omite o título e gera aviso `missing-title`. */
  title: string;
  /** Tom como está no cabeçalho (`Bb (com forma de G)`). null omite a linha `Tom:`. */
  tone: string | null;
  /** Capotraste como está no cabeçalho (`3ª casa`). null omite a linha `Capotraste:`. */
  capo: string | null;
  lines: ClassifiedLine[];
}

export type TextWarning =
  /** `line` é a linha do corpo (base 1); `line: 0` é o cabeçalho. */
  | { kind: 'unsupported-char'; codePoint: number; line: number }
  /** `line` é a linha do corpo (base 1); `line: 0` é o cabeçalho (título, `Tom:` ou `Capotraste:`). */
  | { kind: 'line-too-long'; line: number; columns: number }
  | { kind: 'missing-title' }
  | { kind: 'empty-body' };

/** Uma linha já pronta para desenhar. `height` em pt; a posição vertical é do writer. */
export interface TextRow {
  role: 'title' | 'meta' | 'section' | 'chords' | 'lyric' | 'label' | 'blank';
  /** Texto final: tabs expandidas, caracteres sem glifo trocados por `?`. Sem espaço à direita. */
  text: string;
  size: number;
  /** D19: true só para `title` e `chords`. */
  bold: boolean;
  height: number;
}

export interface TextLayout {
  /** Tamanho escolhido para o corpo (11, 10, 9 ou 8). */
  bodySize: number;
  /** Linhas de cada página, na ordem. Sempre pelo menos uma página. */
  pages: TextRow[][];
  warnings: TextWarning[];
}

export interface TextLayoutOptions {
  /** Largura de uma célula em em (0,6001 para Liberation Mono). */
  cellEm: number;
  /** Diz se o caractere tem glifo no conjunto monoespaçado ou no de símbolos (null = não tem). */
  coverage: (codePoint: number) => 'mono' | 'symbol' | null;
}

export const PAGE = { width: 595.28, height: 841.89 } as const;
export const MARGIN = 56.7; // 2 cm
export const FIT_SIZES = [11, 10, 9, 8] as const; // corpo (D5)
export const TITLE_SIZES = [14, 13, 12, 11, 10, 9, 8] as const; // título (D18)
export const META_SIZES = [10, 9, 8] as const; // Tom:/Capotraste: (D18)
export const MAX_COLUMNS_AT_MIN = 100; // a 8 pt, 481,88 / (0,6001 × 8) = 100,4 colunas
export const LINE_FACTOR = 1.3; // altura de linha = tamanho × 1,3
export const TAB_STOP = 4;
/** Rodapé `título · p. N/M` (D8): 8 pt, regular, na altura de linha padrão. Reservado em toda página. */
export const FOOTER_HEIGHT = 8 * LINE_FACTOR;

const USABLE_WIDTH = PAGE.width - 2 * MARGIN;
/** Altura útil do corpo de cada página, já descontado o rodapé. */
const USABLE_HEIGHT = PAGE.height - 2 * MARGIN - FOOTER_HEIGHT;

/** Linha do corpo já com texto final e número (base 1) para aviso. */
interface Prepared {
  kind: LineKind;
  text: string;
  line: number;
}

/** Unidade de paginação (D20). `separator` é blank fora de seção: pode ser descartado. */
interface Unit {
  rows: Prepared[];
  separator: boolean;
}

function codePoints(text: string): number[] {
  return Array.from(text, (ch) => ch.codePointAt(0) ?? 0);
}

/** Expande tabs, troca caracteres sem cobertura por `?` e registra avisos. */
function prepareText(
  text: string,
  line: number,
  coverage: TextLayoutOptions['coverage'],
  warnings: TextWarning[],
): string {
  // NFC antes de tudo: `e` + U+0301 vira `é` (1 coluna) em vez de cair fora da cobertura.
  let out = '';
  let col = 0;
  for (const ch of text.normalize('NFC')) {
    if (ch === '\t') {
      const n = TAB_STOP - (col % TAB_STOP);
      out += ' '.repeat(n);
      col += n;
      continue;
    }
    const cp = ch.codePointAt(0) ?? 0;
    if (coverage(cp) === null) {
      warnings.push({ kind: 'unsupported-char', codePoint: cp, line });
      out += '?';
    } else {
      out += ch;
    }
    col += 1;
  }
  return out.replace(/ +$/, '');
}

function columnsOf(text: string): number {
  return codePoints(text).length;
}

function fits(columns: number, size: number, cellEm: number): boolean {
  return columns * cellEm * size <= USABLE_WIDTH;
}

/** Maior tamanho da lista em que cabe; se nenhum cabe, o menor, com aviso line-too-long. */
function fitHeader(
  text: string,
  sizes: readonly number[],
  cellEm: number,
  warnings: TextWarning[],
): number {
  const columns = columnsOf(text);
  for (const size of sizes) {
    if (fits(columns, size, cellEm)) return size;
  }
  const smallest = sizes[sizes.length - 1] ?? 8;
  warnings.push({ kind: 'line-too-long', line: 0, columns });
  return smallest;
}

/** Consome um acorde (com a letra seguinte, se houver) e os labels que colam nele. */
function takeContent(body: Prepared[], start: number): { rows: Prepared[]; next: number } {
  const first = body[start] as Prepared;
  const rows: Prepared[] = [first];
  let k = start + 1;
  if (first.kind === 'chords' && body[k]?.kind === 'lyric') {
    rows.push(body[k] as Prepared);
    k++;
  }
  while (body[k]?.kind === 'label') {
    rows.push(body[k] as Prepared);
    k++;
  }
  return { rows, next: k };
}

/** Agrupa o corpo em unidades de paginação (D20). */
function buildUnits(body: Prepared[]): Unit[] {
  const units: Unit[] = [];
  let i = 0;
  while (i < body.length) {
    const cur = body[i] as Prepared;

    if (cur.kind === 'blank') {
      // Blank antes de qualquer unidade (início do corpo) é descartado.
      if (units.length > 0) units.push({ rows: [cur], separator: true });
      i++;
      continue;
    }

    if (cur.kind === 'label') {
      // Label cola na unidade anterior; separadores entre eles saem.
      while (units.at(-1)?.separator) units.pop();
      const prev = units.at(-1);
      if (prev) prev.rows.push(cur);
      else units.push({ rows: [cur], separator: false });
      i++;
      continue;
    }

    if (cur.kind === 'section') {
      let j = i + 1;
      const between: Prepared[] = [];
      while (body[j]?.kind === 'blank' || body[j]?.kind === 'label') {
        between.push(body[j] as Prepared);
        j++;
      }
      const after = body[j];
      if (after && (after.kind === 'chords' || after.kind === 'lyric')) {
        // seção + blank + labels + unidade seguinte: uma unidade só (D20.3)
        const { rows, next } = takeContent(body, j);
        units.push({ rows: [cur, ...between, ...rows], separator: false });
        i = next;
      } else {
        // seção sem conteúdo depois (última linha, ou seguida de outra seção): fica sozinha
        units.push({ rows: [cur], separator: false });
        i++;
      }
      continue;
    }

    // chords ou lyric: unidade de duas linhas (chords + lyric) ou de uma
    const { rows, next } = takeContent(body, i);
    units.push({ rows, separator: false });
    i = next;
  }
  return units;
}

/**
 * Layout puro de uma cifra em texto monoespaçado (sem `pdf-lib`).
 * Tamanho do corpo automático (D5), cabeçalho na página 1 (D18), negrito por papel (D19),
 * paginação gulosa por unidades (D20). Mesma entrada, mesma saída.
 */
export function layoutTextCifra(cifra: TextCifra, options: TextLayoutOptions): TextLayout {
  const { cellEm, coverage } = options;
  const warnings: TextWarning[] = [];

  // Corpo: texto final e contagem de colunas.
  const body: Prepared[] = cifra.lines.map((l, idx) => ({
    kind: l.kind,
    text: prepareText(l.text, idx + 1, coverage, warnings),
    line: idx + 1,
  }));
  const maxColumns = body.reduce((max, l) => Math.max(max, columnsOf(l.text)), 0);

  // D5: maior tamanho em que a linha mais longa cabe; se nenhum cabe, 8 pt.
  const bodySize: number = FIT_SIZES.find((s) => fits(maxColumns, s, cellEm)) ?? 8;
  // Só cai para 8 pt quando a linha mais longa passa de MAX_COLUMNS_AT_MIN; logo, aviso = mesma condição.
  for (const l of body) {
    const columns = columnsOf(l.text);
    if (columns > MAX_COLUMNS_AT_MIN)
      warnings.push({ kind: 'line-too-long', line: l.line, columns });
  }
  const bodyHeight = bodySize * LINE_FACTOR;

  // Cabeçalho (só na página 1): título, Tom:, Capotraste:, linha em branco.
  const header: TextRow[] = [];
  const title = cifra.title.trim();
  if (title === '') {
    warnings.push({ kind: 'missing-title' });
  } else {
    const text = prepareText(title, 0, coverage, warnings);
    const size = fitHeader(text, TITLE_SIZES, cellEm, warnings);
    header.push({ role: 'title', text, size, bold: true, height: size * LINE_FACTOR });
  }
  const metaLines: string[] = [];
  if (cifra.tone !== null) metaLines.push(`Tom: ${cifra.tone}`);
  if (cifra.capo !== null) metaLines.push(`Capotraste: ${cifra.capo}`);
  for (const raw of metaLines) {
    const text = prepareText(raw, 0, coverage, warnings);
    const size = fitHeader(text, META_SIZES, cellEm, warnings);
    header.push({ role: 'meta', text, size, bold: false, height: size * LINE_FACTOR });
  }
  header.push({ role: 'blank', text: '', size: bodySize, bold: false, height: bodyHeight });

  // Paginação gulosa por unidades.
  const units = buildUnits(body);
  if (units.length === 0) warnings.push({ kind: 'empty-body' });

  const pages: TextRow[][] = [];
  let current: TextRow[] = [...header];
  let used = header.reduce((sum, r) => sum + r.height, 0);
  let bodyOnPage = 0;

  for (const unit of units) {
    const rows: TextRow[] = unit.rows.map((r) => ({
      role: r.kind,
      text: r.text,
      size: bodySize,
      bold: r.kind === 'chords',
      height: bodyHeight,
    }));
    const height = rows.reduce((sum, r) => sum + r.height, 0);

    if (unit.separator) {
      // D20.5: separador sai se couber; se não couber, é descartado. Nunca abre página.
      if (bodyOnPage > 0 && used + height <= USABLE_HEIGHT) {
        current.push(...rows);
        used += height;
        bodyOnPage += rows.length;
      }
      continue;
    }

    if (bodyOnPage > 0 && used + height > USABLE_HEIGHT) {
      pages.push(current);
      current = [];
      used = 0;
      bodyOnPage = 0;
    }
    current.push(...rows);
    used += height;
    bodyOnPage += rows.length;
  }
  pages.push(current);

  return { bodySize, pages, warnings };
}
