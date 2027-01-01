import { describe, expect, it } from 'vitest';
import { composeCifraText } from './cifraclubImport';
import type { ComposeInput } from './cifraclubImport';
import { formatCifraClub } from './cifraclub';
import { removeCapo } from './cifraclubCapo';
import { parseKey } from './keys';
import { BODY_HTML, CAPO, TONE } from './__tests__/cifraclubFixtures';

const key = (name: string) => parseKey(name)!;
const lines = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_HTML }).lines;

function input(overrides: Partial<ComposeInput> = {}): ComposeInput {
  return { tone: TONE, key: key('Bb'), capo: CAPO, lines, keepCapo: true, ...overrides };
}

describe('composeCifraText', () => {
  it('remover: tom soante no cabeçalho, sem linha de capotraste, corpo transposto', () => {
    const result = composeCifraText(input({ keepCapo: false }));
    const expectedBody = removeCapo({ capo: CAPO, shapeKey: key('G'), lines })!.text;

    expect(result.key?.name).toBe('Bb');
    expect(result.text.startsWith('Tom: Bb\n\n')).toBe(true);
    expect(result.text).not.toContain('Capotraste:');
    expect(result.text).toBe(`Tom: Bb\n\n${expectedBody}`);
    expect(result.capoRemovable).toBe(true);
    expect(result.semitones).toBe(3);
    expect(result.shapeAssumed).toBe(false);
  });

  it('manter: tom das formas e capotraste no cabeçalho, corpo sem transposição', () => {
    const result = composeCifraText(input({ keepCapo: true }));

    expect(result.key?.name).toBe('G');
    expect(result.text.startsWith('Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n')).toBe(true);
    expect(result.text).toBe(
      `Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n${lines.map((l) => l.text).join('\n')}`,
    );
    expect(result.capoRemovable).toBe(true);
    expect(result.semitones).toBe(0);
  });

  it('tom G sem expressão + 2ª casa + remover: suposição, tom soante A', () => {
    const result = composeCifraText({
      tone: 'G',
      key: key('G'),
      capo: '2ª casa',
      lines,
      keepCapo: false,
    });

    expect(result.shapeAssumed).toBe(true);
    expect(result.key?.name).toBe('A');
    expect(result.text.startsWith('Tom: A\n\n')).toBe(true);
  });

  it('capotraste não reconhecido + remover: não remove, tom é o da forma', () => {
    const result = composeCifraText(input({ capo: 'Capo 2', keepCapo: false }));

    expect(result.capoRemovable).toBe(false);
    expect(result.key?.name).toBe('G');
    expect(result.text).toContain('Capotraste: Capo 2');
  });

  it('sem capotraste e expressão consistente: tom G, nada a remover', () => {
    const result = composeCifraText({
      tone: 'G',
      key: key('G'),
      capo: null,
      lines,
      keepCapo: false,
    });

    expect(result.key?.name).toBe('G');
    expect(result.text.startsWith('Tom: G\n\n')).toBe(true);
    expect(result.capoRemovable).toBe(false);
    expect(result.shapeAssumed).toBe(false);
  });

  it('sem capotraste e expressão inconsistente (D23): tom do cabeçalho, expressão mantida', () => {
    const result = composeCifraText(input({ key: key('Bb'), capo: null, keepCapo: false }));

    expect(result.key?.name).toBe('Bb');
    expect(result.text.startsWith('Tom: Bb (com forma de G)\n\n')).toBe(true);
    expect(result.text).not.toContain('Capotraste:');
    expect(result.capoRemovable).toBe(false);
    expect(result.shapeAssumed).toBe(false);
    expect(result.semitones).toBe(0);
  });

  it('sem tom e sem capotraste: só o corpo, sem linha em branco no início', () => {
    const result = composeCifraText({
      tone: null,
      key: null,
      capo: null,
      lines,
      keepCapo: true,
    });

    expect(result.key).toBeNull();
    expect(result.text.startsWith('\n')).toBe(false);
    expect(result.text).toBe(lines.map((l) => l.text).join('\n'));
  });

  it('corpo vazio: cabeçalho sem linha em branco no fim', () => {
    const result = composeCifraText(input({ lines: [], keepCapo: true }));

    expect(result.text).toBe('Tom: Bb (com forma de G)\nCapotraste: 3ª casa');
  });
});
