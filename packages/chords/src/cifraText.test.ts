import { describe, expect, it } from 'vitest';
import { cifraTextStats } from './cifraText';

describe('cifraTextStats', () => {
  it('conta acordes só em linhas de acorde', () => {
    const text = ['G  D  Em', 'Grande é o Senhor'].join('\n');
    expect(cifraTextStats(text).chordCount).toBe(3);
  });

  it('não conta (2x), rótulos de seção nem a palavra de letra', () => {
    const text = ['[Refrão]', 'G  D (2x)', 'Amor de Deus'].join('\n');
    expect(cifraTextStats(text)).toEqual({
      chordCount: 2,
      lyrics: 'Amor de Deus',
    });
  });

  it('lyrics traz só linhas de letra, sem espaços nas pontas, unidas por \\n', () => {
    const text = [
      'D          G',
      '   Grande é o Senhor   ',
      '',
      '[Refrão]',
      'A          D',
      'Sonda-me, ó Deus',
    ].join('\n');
    expect(cifraTextStats(text).lyrics).toBe('Grande é o Senhor\nSonda-me, ó Deus');
  });

  it('aceita quebra de linha \\r\\n', () => {
    const text = 'D          G\r\nGrande é o Senhor\r\n';
    expect(cifraTextStats(text)).toEqual({ chordCount: 2, lyrics: 'Grande é o Senhor' });
  });

  it('texto sem acorde tem chordCount 0', () => {
    expect(cifraTextStats('Grande é o Senhor\nSonda-me')).toEqual({
      chordCount: 0,
      lyrics: 'Grande é o Senhor\nSonda-me',
    });
  });

  it('texto vazio tem chordCount 0 e letra vazia', () => {
    expect(cifraTextStats('')).toEqual({ chordCount: 0, lyrics: '' });
  });

  it('A sozinho acima de letra conta como acorde', () => {
    const text = ['A', 'Grande é o Senhor'].join('\n');
    expect(cifraTextStats(text)).toEqual({ chordCount: 1, lyrics: 'Grande é o Senhor' });
  });

  it('A sozinho no fim do texto vira letra e não conta', () => {
    const text = ['Grande é o Senhor', 'A'].join('\n');
    expect(cifraTextStats(text)).toEqual({ chordCount: 0, lyrics: 'Grande é o Senhor\nA' });
  });

  it('acorde entre colchetes conta', () => {
    const text = ['[Am]  [G]', 'Sonda-me'].join('\n');
    expect(cifraTextStats(text).chordCount).toBe(2);
  });
});
