import type { ClassifiedLine, LineKind } from '@cifras/chords';
import { describe, expect, it } from 'vitest';
import { layoutTextCifra, type TextCifra, type TextLayoutOptions } from '../src/textLayout';

// Largura útil = 595,28 − 2 × 56,7 = 481,88 pt. Altura útil = 841,89 − 2 × 56,7 − 10,4 (rodapé) = 718,09 pt.
const cellEm = 0.6001;
const coverage = ((cp: number) => {
  if (cp === 0x266d || cp === 0x266f) return 'symbol';
  if (cp >= 0x20 && cp <= 0xff) return 'mono';
  return null;
}) as TextLayoutOptions['coverage'];
const options: TextLayoutOptions = { cellEm, coverage };

const line = (kind: LineKind, text = ''): ClassifiedLine => ({ kind, text, ambiguous: false });
const cifra = (lines: ClassifiedLine[], extra: Partial<TextCifra> = {}): TextCifra => ({
  title: 'Musica',
  tone: null,
  capo: null,
  lines,
  ...extra,
});
/** Linhas de letra com texto único `l0`, `l1`, … (para conferir a ordem e a página). */
const lyrics = (n: number, from = 0): ClassifiedLine[] =>
  Array.from({ length: n }, (_, i) => line('lyric', `l${from + i}`));
const texts = (page: { text: string }[] | undefined) => (page ?? []).map((r) => r.text);
const roles = (page: { role: string }[] | undefined) => (page ?? []).map((r) => r.role);

describe('layoutTextCifra: corpo (D5)', () => {
  const bodySizeOf = (columns: number, extra: ClassifiedLine[] = []) =>
    layoutTextCifra(cifra([line('lyric', 'a'.repeat(columns)), ...extra]), options).bodySize;

  it('escolhe 11 pt quando a linha mais longa tem 72 colunas', () => {
    // 72 × 0,6001 × 11 = 475,3 ≤ 481,88
    expect(bodySizeOf(72)).toBe(11);
  });

  it('não cabe 11 pt com 73 colunas: escolhe 10 pt', () => {
    // 73 × 0,6001 × 11 = 481,8803 > 481,88 (por 0,0003 pt)
    expect(bodySizeOf(73)).toBe(10);
  });

  it('escolhe 10 pt para 80 colunas', () => {
    // 80 × 0,6001 × 10 = 480,1 ≤ 481,88; a 11 pt não cabe
    expect(bodySizeOf(80)).toBe(10);
  });

  it('escolhe 9 pt para 85 colunas e 8 pt para 90', () => {
    // 85 a 10 pt = 510,1 (não cabe); 85 a 9 pt = 459,1 (cabe)
    expect(bodySizeOf(85)).toBe(9);
    // 90 a 9 pt = 486,1 (não cabe); 90 a 8 pt = 432,1 (cabe)
    expect(bodySizeOf(90)).toBe(8);
  });

  it('cai para 8 pt e avisa line-too-long acima de 100 colunas', () => {
    // 100 a 8 pt = 480,1 ≤ 481,88: sem aviso
    const ok = layoutTextCifra(cifra([line('lyric', 'a'.repeat(100))]), options);
    expect(ok.bodySize).toBe(8);
    expect(ok.warnings).toEqual([]);

    // 101 a 8 pt = 484,1: passa da margem, aviso com a linha do corpo (base 1)
    const long = layoutTextCifra(cifra([line('lyric', 'a'.repeat(101))]), options);
    expect(long.bodySize).toBe(8);
    expect(long.warnings).toContainEqual({ kind: 'line-too-long', line: 1, columns: 101 });
  });

  it('um só tamanho para o documento: a linha mais longa decide', () => {
    const layout = layoutTextCifra(
      cifra([line('lyric', 'a'.repeat(10)), line('chords', 'b'.repeat(73))]),
      options,
    );
    expect(layout.bodySize).toBe(10);
  });

  it('expande tab para a próxima parada de 4 colunas', () => {
    const layout = layoutTextCifra(cifra([line('lyric', 'a\tb')]), options);
    const body = layout.pages.flat().find((r) => r.role === 'lyric');
    expect(body?.text).toBe('a   b');
    expect(layout.warnings).toEqual([]);
  });

  it('troca caractere sem cobertura por ? e avisa unsupported-char com a linha', () => {
    const layout = layoutTextCifra(cifra([line('lyric', 'ok'), line('lyric', 'ab€c')]), options);
    const body = layout.pages.flat().filter((r) => r.role === 'lyric');
    expect(body[1]?.text).toBe('ab?c');
    expect(layout.warnings).toEqual([{ kind: 'unsupported-char', codePoint: 0x20ac, line: 2 }]);
  });

  it('normaliza NFD para NFC: e + U+0301 vira é (1 coluna) sem aviso', () => {
    const layout = layoutTextCifra(cifra([line('lyric', 'Me\u0301u')]), options);
    const body = layout.pages.flat().find((r) => r.role === 'lyric');
    expect(body?.text).toBe('M\u00e9u');
    expect(Array.from(body?.text ?? '').length).toBe(3);
    expect(layout.warnings).toEqual([]);
  });

  it('mantém ♭ e ♯ no texto (cobertura symbol) sem aviso', () => {
    const layout = layoutTextCifra(cifra([line('chords', 'C♯ G♭')]), options);
    const chords = layout.pages.flat().find((r) => r.role === 'chords');
    expect(chords?.text).toBe('C♯ G♭');
    expect(layout.warnings).toEqual([]);
  });
});

describe('layoutTextCifra: cabeçalho (D18)', () => {
  it('título em negrito a 14 pt quando tem até 57 colunas', () => {
    // 57 × 0,6001 × 14 = 478,9 ≤ 481,88
    const layout = layoutTextCifra(cifra(lyrics(1), { title: 'a'.repeat(57) }), options);
    const title = layout.pages[0]?.[0];
    expect(title?.role).toBe('title');
    expect(title?.size).toBe(14);
    expect(title?.bold).toBe(true);
    expect(title?.height).toBeCloseTo(14 * 1.3);
  });

  it('título com 58 colunas sai a 13 pt', () => {
    // 58 × 0,6001 × 14 = 487,3 (não cabe); × 13 = 452,5 (cabe)
    const layout = layoutTextCifra(cifra(lyrics(1), { title: 'a'.repeat(58) }), options);
    expect(layout.pages[0]?.[0]?.size).toBe(13);
  });

  it('título sem caber a 8 pt sai pela margem com line-too-long e line: 0', () => {
    // 101 × 0,6001 × 8 = 484,1 (não cabe nem a 8 pt)
    const layout = layoutTextCifra(cifra(lyrics(1), { title: 'a'.repeat(101) }), options);
    expect(layout.pages[0]?.[0]?.size).toBe(8);
    expect(layout.warnings).toContainEqual({ kind: 'line-too-long', line: 0, columns: 101 });
  });

  it('Tom: e Capotraste: em 10 pt regular; reduzem até 8 pt se não cabem', () => {
    const normal = layoutTextCifra(
      cifra(lyrics(1), { tone: 'Bb (com forma de G)', capo: '3ª casa' }),
      options,
    );
    const meta = normal.pages[0]?.filter((r) => r.role === 'meta') ?? [];
    expect(meta.map((r) => r.text)).toEqual(['Tom: Bb (com forma de G)', 'Capotraste: 3ª casa']);
    expect(meta.every((r) => r.size === 10 && r.bold === false)).toBe(true);

    // "Tom: " + 90 = 95 colunas: a 9 pt = 512,9 (não cabe); a 8 pt = 456,1 (cabe)
    const longTone = layoutTextCifra(cifra(lyrics(1), { tone: 'a'.repeat(90) }), options);
    expect(longTone.pages[0]?.find((r) => r.role === 'meta')?.size).toBe(8);
  });

  it('cabeçalho só na página 1, seguido de linha em branco', () => {
    // 60 linhas de letra: a página 1 comporta 47 (ver contas no bloco de unidades); a 2 começa no corpo.
    const layout = layoutTextCifra(cifra(lyrics(60), { tone: 'C', capo: '1ª casa' }), options);
    expect(layout.pages.length).toBeGreaterThan(1);
    expect(roles(layout.pages[0]).slice(0, 4)).toEqual(['title', 'meta', 'meta', 'blank']);
    expect(roles(layout.pages[1])[0]).toBe('lyric');
    expect(
      layout.pages
        .slice(1)
        .flat()
        .some((r) => r.role === 'title' || r.role === 'meta'),
    ).toBe(false);
  });

  it('omite Tom: e Capotraste: quando são null', () => {
    const layout = layoutTextCifra(cifra(lyrics(1), { tone: null, capo: null }), options);
    expect(layout.pages[0]?.some((r) => r.role === 'meta')).toBe(false);
  });

  it('omite o título e avisa missing-title quando vazio', () => {
    const layout = layoutTextCifra(cifra(lyrics(1), { title: '' }), options);
    expect(layout.pages[0]?.some((r) => r.role === 'title')).toBe(false);
    expect(layout.warnings).toContainEqual({ kind: 'missing-title' });
  });
});

describe('layoutTextCifra: negrito (D19)', () => {
  it('title e chords são bold; meta, section, lyric, label e blank são regulares', () => {
    const layout = layoutTextCifra(
      cifra(
        [
          line('section', '[Refrão]'),
          line('blank'),
          line('chords', 'C G'),
          line('lyric', 'letra'),
          line('label', '(2x)'),
        ],
        { tone: 'C', capo: null },
      ),
      options,
    );
    const byRole = (role: string) => layout.pages.flat().filter((r) => r.role === role);
    expect(byRole('title').every((r) => r.bold)).toBe(true);
    expect(byRole('chords').every((r) => r.bold)).toBe(true);
    for (const role of ['meta', 'section', 'lyric', 'label', 'blank']) {
      expect(byRole(role).every((r) => !r.bold)).toBe(true);
    }
  });
});

describe('layoutTextCifra: unidades e paginação (D20)', () => {
  // Contas da página 1: 718,09 − (título 18,2 + linha em branco 14,3) = 685,59 pt para o corpo.
  // Linha de corpo a 11 pt = 14,3 pt. 47 linhas = 672,1 (cabem); 48 = 686,4 (não cabem).
  // Demais páginas: 718,09 / 14,3 = 50 linhas (715,0).

  it('acordes e letra da mesma unidade não se separam em quebra de página', () => {
    // 47 linhas = 672,1; acorde + letra (28,6) passam de 685,59.
    const layout = layoutTextCifra(
      cifra([...lyrics(47), line('chords', 'C'), line('lyric', 'L')]),
      options,
    );
    expect(layout.pages.length).toBe(2);
    expect(texts(layout.pages[0]).at(-1)).toBe('l46');
    expect(roles(layout.pages[1])).toEqual(['chords', 'lyric']);
  });

  it('seção + blank real + unidade seguinte formam uma unidade: seção não fica no fim da página', () => {
    // 46 linhas = 657,8: sobram 27,79. A seção sozinha (14,3) couberia, mas seção + blank (28,6)
    // já não cabe, e a unidade inteira (57,2) vai para a página 2.
    const layout = layoutTextCifra(
      cifra([
        ...lyrics(46),
        line('section', '[Refrão]'),
        line('blank'),
        line('chords', 'C'),
        line('lyric', 'L'),
      ]),
      options,
    );
    expect(texts(layout.pages[0]).at(-1)).toBe('l45');
    expect(roles(layout.pages[1])).toEqual(['section', 'blank', 'chords', 'lyric']);
  });

  it('seção fica com a unidade seguinte mesmo com label entre eles', () => {
    const layout = layoutTextCifra(
      cifra([
        ...lyrics(46),
        line('section', '[Refrão]'),
        line('blank'),
        line('label', '(2x)'),
        line('chords', 'C'),
        line('lyric', 'L'),
      ]),
      options,
    );
    expect(texts(layout.pages[0]).at(-1)).toBe('l45');
    expect(roles(layout.pages[1])).toEqual(['section', 'blank', 'label', 'chords', 'lyric']);
  });

  it('seção que é a última linha do corpo fica sozinha, como última linha do documento', () => {
    // 47 linhas enchem a página 1 (672,1). A seção (14,3) passa de 685,59: vai sozinha para a página 2.
    const layout = layoutTextCifra(cifra([...lyrics(47), line('section', '[Final]')]), options);
    expect(layout.pages.length).toBe(2);
    expect(roles(layout.pages[1])).toEqual(['section']);
  });

  it('label (Nx) cola na unidade anterior: não abre página sozinho', () => {
    // 45 linhas = 643,5. Acorde + letra = 28,6 (cabem: 672,1). O label (14,3) passa de 685,59:
    // a unidade inteira (acorde, letra, label) vai para a página 2.
    const layout = layoutTextCifra(
      cifra([...lyrics(45), line('chords', 'C'), line('lyric', 'L'), line('label', '(2x)')]),
      options,
    );
    expect(texts(layout.pages[0]).at(-1)).toBe('l44');
    expect(roles(layout.pages[1])).toEqual(['chords', 'lyric', 'label']);
  });

  it('blank fora de seção sai se couber depois da unidade anterior', () => {
    // 46 linhas = 657,8; blank = 672,1 (cabe); a letra seguinte (686,4) não cabe.
    const layout = layoutTextCifra(
      cifra([...lyrics(46), line('blank'), line('lyric', 'next')]),
      options,
    );
    expect(roles(layout.pages[0]).at(-1)).toBe('blank');
    expect(texts(layout.pages[1])).toEqual(['next']);
  });

  it('blank fora de seção é descartado se não couber e nunca abre página', () => {
    // 47 linhas = 672,1; blank (686,4) não cabe: some. A página 2 começa pela letra.
    const layout = layoutTextCifra(
      cifra([...lyrics(47), line('blank'), line('lyric', 'next')]),
      options,
    );
    expect(layout.pages.length).toBe(2);
    expect(roles(layout.pages[1])).toEqual(['lyric']);
    expect(texts(layout.pages[1])).toEqual(['next']);
  });

  it('linha em branco nunca é a primeira linha de página', () => {
    const layout = layoutTextCifra(
      cifra([...lyrics(47), line('blank'), line('lyric', 'next')]),
      options,
    );
    for (const page of layout.pages.slice(1)) {
      expect(page[0]?.role).not.toBe('blank');
    }
    // Blank no início do corpo (sem unidade anterior) também sai.
    const leading = layoutTextCifra(cifra([line('blank'), line('lyric', 'a')]), options);
    expect(roles(leading.pages[0])).toEqual(['title', 'blank', 'lyric']);
  });

  it('cifra sem linhas de corpo: uma página, aviso empty-body', () => {
    const layout = layoutTextCifra(cifra([]), options);
    expect(layout.pages.length).toBe(1);
    expect(layout.warnings).toContainEqual({ kind: 'empty-body' });
  });

  it('reserva o rodapé em toda página: 47 linhas na página 1 e 50 nas seguintes', () => {
    // Página 1: 47 linhas (672,1). Demais: 718,09 / 14,3 = 50 linhas (715,0); a 51ª não cabe.
    const layout = layoutTextCifra(cifra(lyrics(97)), options);
    expect(layout.pages.length).toBe(2);
    expect(layout.pages[0]?.filter((r) => r.role === 'lyric').length).toBe(47);
    expect(layout.pages[1]?.length).toBe(50);

    const next = layoutTextCifra(cifra(lyrics(98)), options);
    expect(next.pages.length).toBe(3);
    expect(next.pages[2]?.map((r) => r.text)).toEqual(['l97']);
  });

  it('é determinístico: mesma entrada, mesma saída', () => {
    const input = cifra(
      [
        ...lyrics(60),
        line('section', '[Refrão]'),
        line('blank'),
        line('chords', 'C'),
        line('lyric', 'L'),
      ],
      {
        tone: 'C',
        capo: '2ª casa',
      },
    );
    expect(layoutTextCifra(input, options)).toEqual(layoutTextCifra(input, options));
  });
});
