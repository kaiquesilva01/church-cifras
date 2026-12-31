import { PDFDocument, rgb } from 'pdf-lib';
import type { PDFFont, PDFPage } from 'pdf-lib';
import type { FontBytesLoader } from './fonts';
import { fontkit, type FontkitFont } from './fontkit';
import {
  layoutTextCifra,
  MARGIN,
  PAGE,
  type TextCifra,
  type TextLayoutOptions,
  type TextRow,
  type TextWarning,
} from './textLayout';

export interface TextWriterLoaders {
  /** Carrega `mono-regular` e `mono-bold` (Cifras Mono, via `FontId`). */
  loadFont: FontBytesLoader;
  /** Carrega `fonts/CifrasSymbols-Regular.ttf` (`♭` e `♯`). */
  loadSymbolFont: () => Promise<Uint8Array>;
}

export interface TextWriteResult {
  pdf: Uint8Array;
  warnings: TextWarning[];
}

export interface TextWriter {
  write(cifra: TextCifra): Promise<TextWriteResult>;
}

const BLACK = rgb(0, 0, 0);
const FOOTER_SIZE = 8;

/** Glyph id 0 = `.notdef`, ou seja, o caractere não existe na fonte. */
const hasGlyph = (font: FontkitFont, cp: number): boolean => font.glyphForCodePoint(cp).id !== 0;

/** Writer de cifra-texto → PDF do zero (D1). Não é `ChordWriter`. */
export function createTextWriter(loaders: TextWriterLoaders): TextWriter {
  return {
    async write(cifra) {
      // Fontes reduzidas de `fonts/` (não as originais): cobertura e avanços vêm delas.
      const monoRegularBytes = await loaders.loadFont('mono-regular');
      const monoBoldBytes = await loaders.loadFont('mono-bold');
      const symbolBytes = await loaders.loadSymbolFont();
      const monoRegularFont = fontkit.create(monoRegularBytes) as FontkitFont;
      const symbolFont = fontkit.create(symbolBytes) as FontkitFont;

      const advanceEm = (font: FontkitFont, cp: number): number =>
        font.glyphForCodePoint(cp).advanceWidth / font.unitsPerEm;
      const cellEm = advanceEm(monoRegularFont, 0x41); // `A`: célula monoespaçada (D4)

      const coverage: TextLayoutOptions['coverage'] = (cp) => {
        if (hasGlyph(monoRegularFont, cp)) return 'mono';
        if (hasGlyph(symbolFont, cp)) return 'symbol';
        return null;
      };

      const layout = layoutTextCifra(cifra, { cellEm, coverage });

      const doc = await PDFDocument.create();
      doc.registerFontkit(fontkit);
      // Not subset: fontkit's subsetter emits broken outlines for several glyphs (see overlayWriter.ts).
      // The reduced files already carry only the needed glyphs, so embedding them whole is cheap.
      const monoRegular: PDFFont = await doc.embedFont(monoRegularBytes, { subset: false });
      const monoBold: PDFFont = await doc.embedFont(monoBoldBytes, { subset: false });
      const symbol: PDFFont = await doc.embedFont(symbolBytes, { subset: false });

      // O rodapé usa o título com a mesma preparação do cabeçalho (NFC, `?` sem cobertura). Os avisos
      // já vêm do cabeçalho (`layout.warnings`, linha 0), então não se repetem aqui.
      const title = prepareFooterTitle(cifra.title, coverage);
      const total = layout.pages.length;

      layout.pages.forEach((rows, index) => {
        const page = doc.addPage([PAGE.width, PAGE.height]);
        drawRows(page, rows, { monoRegular, monoBold, symbol, cellEm, coverage, symbolFont });
        drawFooter(page, monoRegular, title, index + 1, total);
      });

      return {
        pdf: await doc.save(),
        warnings: layout.warnings,
      };
    },
  };
}

interface DrawContext {
  monoRegular: PDFFont;
  monoBold: PDFFont;
  symbol: PDFFont;
  cellEm: number;
  coverage: NonNullable<TextLayoutOptions['coverage']>;
  symbolFont: FontkitFont;
}

/** Título do rodapé: NFC, caractere sem cobertura vira `?`, sem espaço nas pontas (igual ao cabeçalho). */
export function prepareFooterTitle(
  title: string,
  coverage: NonNullable<TextLayoutOptions['coverage']>,
): string {
  const prepared = Array.from(title.normalize('NFC'), (ch) =>
    coverage(ch.codePointAt(0) ?? 0) === null ? '?' : ch,
  ).join('');
  return prepared.trim();
}

/**
 * Posição horizontal de um símbolo na coluna `col` (D17): centralizado na célula de `cellEm`.
 * Com `adv === cellEm` dá a mesma posição de um caractere mono. Função pura, exportada para teste.
 */
export function symbolX(col: number, cellEm: number, adv: number, size: number): number {
  return MARGIN + (col * cellEm + (cellEm - adv) / 2) * size;
}

/**
 * Desenha as linhas de uma página de cima para baixo. Linha em branco ocupa altura, não desenha.
 * Vertical: o cursor começa na margem superior. Cada linha tem a altura de `row.height` (tamanho × 1,3),
 * e a linha de base fica `row.size` abaixo do topo dessa linha. Assim o texto encosta no topo da
 * célula, com o espaço extra de 0,3 × tamanho embaixo. É o mesmo critério de altura de `textLayout.ts`:
 * o desenho não mede fonte, só usa o tamanho e o fator de linha.
 */
function drawRows(page: PDFPage, rows: TextRow[], ctx: DrawContext): void {
  let cursor = PAGE.height - MARGIN;
  for (const row of rows) {
    const baseline = cursor - row.size;
    cursor -= row.height;
    if (row.role === 'blank' || row.text === '') continue;
    drawRow(page, row, baseline, ctx);
  }
}

/**
 * Uma linha: caracteres mono juntos em um `drawText` na coluna inicial; cada símbolo sozinho,
 * na sua coluna. Posições de D17 (símbolo centralizado na célula). Sem medição de texto.
 */
function drawRow(page: PDFPage, row: TextRow, baseline: number, ctx: DrawContext): void {
  const monoFont = row.bold ? ctx.monoBold : ctx.monoRegular;
  let runStart = 0;
  let runText = '';
  let col = 0;

  const flush = () => {
    if (runText === '') return;
    page.drawText(runText, {
      x: MARGIN + runStart * ctx.cellEm * row.size,
      y: baseline,
      size: row.size,
      font: monoFont,
      color: BLACK,
    });
    runText = '';
  };

  for (const ch of row.text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (ctx.coverage(cp) === 'symbol') {
      flush();
      const adv = ctx.symbolFont.glyphForCodePoint(cp).advanceWidth / ctx.symbolFont.unitsPerEm;
      const x = symbolX(col, ctx.cellEm, adv, row.size);
      page.drawText(ch, { x, y: baseline, size: row.size, font: ctx.symbol, color: BLACK });
    } else {
      if (runText === '') runStart = col;
      runText += ch;
    }
    col += 1;
  }
  flush();
}

/** Rodapé em toda página (D8): `título · p. N/M`, 8 pt, centralizado na base da margem. */
function drawFooter(page: PDFPage, font: PDFFont, title: string, n: number, total: number): void {
  const label = title === '' ? `p. ${n}/${total}` : `${title} · p. ${n}/${total}`;
  const width = font.widthOfTextAtSize(label, FOOTER_SIZE);
  page.drawText(label, {
    x: (PAGE.width - width) / 2,
    y: MARGIN,
    size: FOOTER_SIZE,
    font,
    color: BLACK,
  });
}
