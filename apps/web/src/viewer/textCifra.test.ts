import { describe, expect, it } from 'vitest';
import { parseStoredText, storedTextToCifra } from './textCifra';

describe('parseStoredText', () => {
  it('lê Tom e Capotraste do início e classifica o corpo', () => {
    const parsed = parseStoredText(
      'Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n[Intro] G  C9',
    );
    expect(parsed.tone).toBe('Bb (com forma de G)');
    expect(parsed.capo).toBe('3ª casa');
    expect(parsed.lines.map((l) => l.kind)).toEqual(['blank', 'section']);
    expect(parsed.lines.at(-1)?.text).toBe('[Intro] G  C9');
  });

  it('classifica acordes e letra do corpo como no resto do app', () => {
    const parsed = parseStoredText('Tom: G\n\nG          C\nSenhor, tu és bom');
    expect(parsed.lines.map((l) => l.kind)).toEqual(['blank', 'chords', 'lyric']);
  });

  it('texto sem cabeçalho devolve tone e capo null e mantém o corpo inteiro', () => {
    const parsed = parseStoredText('[Refrão]\nG  C');
    expect(parsed.tone).toBeNull();
    expect(parsed.capo).toBeNull();
    expect(parsed.lines.map((l) => l.kind)).toEqual(['section', 'chords']);
  });

  it('só Tom, sem Capotraste', () => {
    const parsed = parseStoredText('Tom: D\n\nD');
    expect(parsed.tone).toBe('D');
    expect(parsed.capo).toBeNull();
  });
});

describe('storedTextToCifra', () => {
  it('monta o TextCifra com título, tom, capotraste e linhas', () => {
    const cifra = storedTextToCifra('Grande é o Senhor', 'Tom: G\nCapotraste: 2ª casa\n\nG  C');
    expect(cifra).toEqual({
      title: 'Grande é o Senhor',
      tone: 'G',
      capo: '2ª casa',
      lines: [
        { kind: 'blank', text: '', ambiguous: false },
        { kind: 'chords', text: 'G  C', ambiguous: false },
      ],
    });
  });

  it('sem cabeçalho, tone e capo vão como null', () => {
    const cifra = storedTextToCifra('Sem cabeçalho', 'G  C');
    expect(cifra.tone).toBeNull();
    expect(cifra.capo).toBeNull();
    expect(cifra.lines).toHaveLength(1);
  });
});
