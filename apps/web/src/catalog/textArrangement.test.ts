import { describe, expect, it } from 'vitest';
import { cifraTextStats } from '@cifras/chords';
import { MAX_ARRANGEMENT_TEXT_CHARS, prepareTextArrangement } from './textArrangement';

const CIFRA = 'D          G\nGrande é o Senhor\n\n[Refrão]\nA          D\nSonda-me, ó Deus';

describe('prepareTextArrangement', () => {
  it('normaliza CRLF para LF e calcula chordCount e lyrics com cifraTextStats', () => {
    const result = prepareTextArrangement(CIFRA.replace(/\n/g, '\r\n'));
    expect(result).toEqual({
      ok: true,
      text: CIFRA,
      chordCount: 4,
      lyrics: 'Grande é o Senhor\nSonda-me, ó Deus',
    });
    expect(result.ok && result.lyrics).toBe(cifraTextStats(CIFRA).lyrics);
  });

  it('remove espaços e quebras no fim do texto sem mexer no miolo', () => {
    const result = prepareTextArrangement(`${CIFRA}\n   \n\n`);
    expect(result).toMatchObject({ ok: true, text: CIFRA });
  });

  it('recusa texto vazio ou só com espaço', () => {
    expect(prepareTextArrangement('')).toEqual({ ok: false, reason: 'empty' });
    expect(prepareTextArrangement('  \n\t \r\n')).toEqual({ ok: false, reason: 'empty' });
  });

  it('aceita exatamente 20.000 caracteres e recusa 20.001 sem cortar', () => {
    const base = 'D  G\n';
    const exact = base + 'a'.repeat(MAX_ARRANGEMENT_TEXT_CHARS - base.length);
    expect([...exact].length).toBe(MAX_ARRANGEMENT_TEXT_CHARS);
    expect(prepareTextArrangement(exact)).toMatchObject({ ok: true, text: exact });

    expect(prepareTextArrangement(`${exact}a`)).toEqual({ ok: false, reason: 'too-long' });
  });

  it('conta caracteres por ponto de código, não por unidade UTF-16', () => {
    // 5 + 19995 = 20000 pontos de código (aceita); em UTF-16 passa de 40000 unidades.
    const text = `D  G\n${'😀'.repeat(MAX_ARRANGEMENT_TEXT_CHARS - 5)}`;
    expect([...text].length).toBe(MAX_ARRANGEMENT_TEXT_CHARS);
    expect(text.length).toBeGreaterThan(MAX_ARRANGEMENT_TEXT_CHARS);
    expect(prepareTextArrangement(text)).toMatchObject({ ok: true, text });
  });

  it('recusa texto sem acorde', () => {
    expect(prepareTextArrangement('Grande é o Senhor\nSonda-me, ó Deus')).toEqual({
      ok: false,
      reason: 'no-chords',
    });
  });
});
