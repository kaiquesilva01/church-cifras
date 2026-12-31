import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import type { ClassifiedLine, LineKind } from '@cifras/chords';
import { readTextLines } from '@cifras/pdf';
import { describe, expect, it } from 'vitest';
import { layoutTextCifra, MARGIN, type TextCifra, type TextLayoutOptions } from '../src/textLayout';
import { createTextWriter, symbolX, type TextWriterLoaders } from '../src/textWriter';
import { loadFontFromDisk } from './helpers';

const fontsDir = resolve(import.meta.dirname, '../fonts');
const symbolPath = resolve(fontsDir, 'CifrasSymbols-Regular.ttf');

const loaders: TextWriterLoaders = {
  loadFont: loadFontFromDisk,
  loadSymbolFont: async () => new Uint8Array(readFileSync(symbolPath)),
};

const line = (kind: LineKind, text = ''): ClassifiedLine => ({ kind, text, ambiguous: false });
const cifra = (lines: ClassifiedLine[], extra: Partial<TextCifra> = {}): TextCifra => ({
  title: 'Musica',
  tone: null,
  capo: null,
  lines,
  ...extra,
});

/** Avanço de um caractere em em, lido direto da fonte (mesmo cálculo do writer). */
async function advanceEm(bytes: Uint8Array, cp: number): Promise<number> {
  const font = fontkit.create(bytes) as fontkit.Font;
  return font.glyphForCodePoint(cp).advanceWidth / font.unitsPerEm;
}

/** Oráculo de cobertura: mesma regra de D10, lida das fontes reduzidas de `fonts/`. */
async function coverageOracle(): Promise<TextLayoutOptions['coverage']> {
  const mono = fontkit.create(await loadFontFromDisk('mono-regular')) as fontkit.Font;
  const sym = fontkit.create(new Uint8Array(readFileSync(symbolPath))) as fontkit.Font;
  return (cp) => {
    if (mono.glyphForCodePoint(cp).id !== 0) return 'mono';
    if (sym.glyphForCodePoint(cp).id !== 0) return 'symbol';
    return null;
  };
}

const pageText = (lines: Awaited<ReturnType<typeof readTextLines>>, page: number) =>
  lines
    .filter((l) => l.page === page)
    .flatMap((l) => l.runs)
    .map((r) => r.text)
    .join(' ')
    .replace(/\s+/g, ' ');

// Corpo longo o bastante para mais de uma página (≈ 48 linhas por página a 11 pt).
const LONG_BODY = Array.from({ length: 120 }, (_, i) => line('lyric', `linha ${i}`));

describe('TextWriter', () => {
  it('gera um PDF que o pdf-lib reabre, com o número de páginas do layout', async () => {
    const input = cifra([line('section', '[Refrão]'), line('blank'), ...LONG_BODY]);
    const { pdf } = await createTextWriter(loaders).write(input);
    const expected = layoutTextCifra(input, {
      cellEm: await advanceEm(await loadFontFromDisk('mono-regular'), 0x41),
      coverage: await coverageOracle(),
    });
    const doc = await PDFDocument.load(pdf);
    expect(expected.pages.length).toBeGreaterThan(1);
    expect(doc.getPageCount()).toBe(expected.pages.length);
  });

  it('coloca o acorde na coluna certa: mono em MARGIN + col × cellEm × tamanho; símbolo com a centralização de D17', async () => {
    // "A♭B": A na coluna 0 (mono), ♭ na coluna 1 (símbolo), B na coluna 2 (mono, depois do símbolo).
    const { pdf } = await createTextWriter(loaders).write(cifra([line('chords', 'A♭B')]));
    const runs = (await readTextLines(pdf)).flatMap((l) => l.runs);
    const a = runs.find((r) => r.text === 'A' && r.fontSize === 11);
    const flat = runs.find((r) => r.text === '♭');
    const b = runs.find((r) => r.text === 'B' && r.fontSize === 11);
    expect(a, 'A desenhado a 11 pt').toBeDefined();
    expect(flat, '♭ desenhado').toBeDefined();
    expect(b, 'B desenhado a 11 pt').toBeDefined();

    const cellEm = await advanceEm(await loadFontFromDisk('mono-regular'), 0x41);
    const symAdv = await advanceEm(new Uint8Array(readFileSync(symbolPath)), 0x266d);
    expect(a!.x).toBeCloseTo(MARGIN, 1);
    expect(flat!.x).toBeCloseTo(symbolX(1, cellEm, symAdv, 11), 1);
    // o mono depois do símbolo volta à coluna certa (2), não fica deslocado pelo símbolo
    expect(b!.x).toBeCloseTo(MARGIN + 2 * cellEm * 11, 1);
  });

  it('symbolX: centraliza o símbolo na célula (D17) e com adv = cellEm dá a posição mono', () => {
    const cellEm = 0.6001;
    // adv bem menor que a célula: a centralização desloca o símbolo meio espaço (0,15 em)
    expect(symbolX(1, cellEm, 0.3, 11)).toBeCloseTo(MARGIN + (cellEm + 0.15005) * 11, 6);
    // a diferença para "sem centralizar" é 0,15 em × tamanho, bem acima da tolerância
    expect(symbolX(1, cellEm, 0.3, 11) - (MARGIN + cellEm * 11)).toBeCloseTo(0.15005 * 11, 6);
    // adv igual à célula: mesma posição de um mono na coluna
    expect(symbolX(3, cellEm, cellEm, 10)).toBeCloseTo(MARGIN + 3 * cellEm * 10, 9);
  });

  it('avanço do negrito igual ao regular, e o acorde em negrito usa CifrasMono-Bold', async () => {
    const regular = await advanceEm(await loadFontFromDisk('mono-regular'), 0x41);
    const bold = await advanceEm(await loadFontFromDisk('mono-bold'), 0x41);
    expect(bold).toBeCloseTo(regular, 6);
    const { pdf } = await createTextWriter(loaders).write(cifra([line('chords', 'A')]));
    const a = (await readTextLines(pdf)).flatMap((l) => l.runs).find((r) => r.text === 'A');
    expect(a?.fontName).toMatch(/CifrasMono-Bold/);
  });

  it('posição vertical: a primeira linha do corpo fica abaixo do título pela altura do título e do cabeçalho em branco', async () => {
    // Título a 14 pt (altura 18,2), linha em branco do cabeçalho a 11 pt (altura 14,3), depois o corpo.
    // Linha de base do título = topo − 14; linha de base do corpo = topo − 18,2 − 14,3 − 11.
    // Distância entre as duas = 18,2 + 14,3 + 11 − 14 = 29,5 pt.
    const { pdf } = await createTextWriter(loaders).write(cifra([line('lyric', 'corpo')]));
    const runs = (await readTextLines(pdf)).flatMap((l) => l.runs);
    const title = runs.find((r) => r.text === 'Musica');
    const body = runs.find((r) => r.text === 'corpo');
    expect(title, 'título desenhado').toBeDefined();
    expect(body, 'corpo desenhado').toBeDefined();
    expect(Math.abs(body!.y - title!.y)).toBeCloseTo(18.2 + 14.3 + 11 - 14, 1);
  });

  it('título vazio: o rodapé sai como "p. N/M", sem " · " sobrando', async () => {
    const { pdf, warnings } = await createTextWriter(loaders).write(
      cifra([line('lyric', 'texto')], { title: '' }),
    );
    expect(warnings).toContainEqual({ kind: 'missing-title' });
    const text = pageText(await readTextLines(pdf), 1);
    expect(text).toContain('p. 1/1');
    expect(text).not.toContain('·');
  });

  it('título com caractere sem cobertura: o rodapé também mostra ? (igual ao cabeçalho)', async () => {
    const { pdf, warnings } = await createTextWriter(loaders).write(
      cifra([line('lyric', 'texto')], { title: 'Sol 中' }),
    );
    expect(warnings.filter((w) => w.kind === 'unsupported-char')).toEqual([
      { kind: 'unsupported-char', codePoint: 0x4e2d, line: 0 },
    ]);
    const text = pageText(await readTextLines(pdf), 1);
    expect(text).toContain('Sol ? · p. 1/1');
  });

  it('desenha ♭ e ♯ pela fonte de símbolos (nome CifrasSymbols no PDF) e o texto extraído traz os dois', async () => {
    const { pdf } = await createTextWriter(loaders).write(cifra([line('chords', 'B♭ C♯')]));
    const runs = (await readTextLines(pdf)).flatMap((l) => l.runs);
    const flat = runs.find((r) => r.text === '♭');
    const sharp = runs.find((r) => r.text === '♯');
    expect(flat?.fontName).toMatch(/CifrasSymbols/);
    expect(sharp?.fontName).toMatch(/CifrasSymbols/);
    const text = runs.map((r) => r.text).join('');
    expect(text).toContain('♭');
    expect(text).toContain('♯');
  });

  it('rodapé em todas as páginas: "título · p. N/M"', async () => {
    const { pdf } = await createTextWriter(loaders).write(
      cifra([line('section', '[Refrão]'), line('blank'), ...LONG_BODY]),
    );
    const lines = await readTextLines(pdf);
    const pages = (await PDFDocument.load(pdf)).getPageCount();
    expect(pages).toBeGreaterThan(1);
    for (let p = 1; p <= pages; p++) {
      expect(pageText(lines, p)).toContain(`Musica · p. ${p}/${pages}`);
    }
  });

  it('caractere sem glifo vira ? no PDF e volta em warnings', async () => {
    const { pdf, warnings } = await createTextWriter(loaders).write(
      cifra([line('lyric', 'Sol 中')]),
    );
    expect(warnings).toContainEqual({ kind: 'unsupported-char', codePoint: 0x4e2d, line: 1 });
    const lines = await readTextLines(pdf);
    expect(pageText(lines, 1)).toContain('Sol ?');
  });

  it('fonte embutida é inteira (subset: false): nenhum nome com prefixo de subset (ABCDEF+)', async () => {
    const { pdf } = await createTextWriter(loaders).write(cifra([line('chords', 'A♭')]));
    const runs = (await readTextLines(pdf)).flatMap((l) => l.runs);
    expect(runs.length).toBeGreaterThan(0);
    for (const r of runs) expect(r.fontName).not.toMatch(/^[A-Z]{6}\+/);
  });
});
