import { describe, expect, it } from 'vitest';
import { htmlToText, stripInvisible } from './cifraclubText';

describe('stripInvisible', () => {
  it('remove \\u200B em qualquer posição', () => {
    expect(stripInvisible('\u200BBa\u200Bla\u200B')).toBe('Bala');
  });

  it('troca \\u00A0 por espaço comum', () => {
    expect(stripInvisible('a\u00A0b')).toBe('a b');
  });
});

describe('htmlToText', () => {
  it('texto puro só remove \\u200B', () => {
    expect(htmlToText('G   C9\n  Oi')).toBe('G   C9\n  Oi');
  });

  it('converte HTML de cifra em texto com quebras', () => {
    expect(htmlToText('<div><b>G</b>   <b>C9</b></div><div>  Um caminho</div>')).toBe(
      'G   C9\n  Um caminho\n',
    );
  });

  it('ignora newline cru entre <div>', () => {
    expect(htmlToText('<div>a</div>\n<div>b</div>')).toBe('a\nb\n');
  });

  it('\\n cru entre texto inline vira espaço (não cola palavras)', () => {
    expect(htmlToText('<b>G</b>\n<b>C9</b>')).toBe('G C9');
  });

  it('\\n cru dentro de texto vira espaço (não cola palavras)', () => {
    expect(htmlToText('texto\nlinha <b>x</b>')).toBe('texto linha x');
  });

  it('<br> vira quebra de linha', () => {
    expect(htmlToText('<b>G</b><br><b>C9</b>')).toBe('G\nC9');
  });

  it('\\n cru logo após </b> seguido de letra vira quebra (par acorde+letra do Cifra Club)', () => {
    expect(htmlToText('<div><b>G</b>  <b>C9</b>\nUm caminho\n</div>')).toBe('G  C9\nUm caminho\n');
  });

  it('\\n\\n cru dentro do mesmo <div> também vira quebra (ex. "Afinação: ...\\n\\n[Intro]")', () => {
    expect(htmlToText('<div>Afinação: D A D\n\n[Intro]\n\n</div>')).toBe(
      'Afinação: D A D\n[Intro]\n',
    );
  });

  it('remove o bloco de tablatura inteiro (<div class="tabs">), acordes dentro inclusive', () => {
    const html =
      '<div><b>E</b>\n</div><div class="tabs"><span class="tab"><b>F#m</b>\nE|--0--|\nB|--1--|\n</span></div><div>depois</div>';
    expect(htmlToText(html)).toBe('E\ndepois\n');
  });

  it('remove o bloco de tablatura mesmo com uma <div> aninhada dentro (não para no primeiro </div>)', () => {
    const html =
      '<div><b>E</b>\n</div><div class="tabs"><div class="ad">x</div>E|--0--|</div><div>depois</div>';
    expect(htmlToText(html)).toBe('E\ndepois\n');
  });

  it('\\n cru logo após acorde seguido de rótulo tipo "2x" antes da letra também vira quebra', () => {
    expect(htmlToText('<div><b>G</b>  2x\nUm caminho\n</div>')).toBe('G  2x\nUm caminho\n');
  });

  it('\\n\\n cru entre dois acordes (sem letra) vira espaço, como um \\n só', () => {
    expect(htmlToText('<b>G</b>\n\n<b>C9</b>')).toBe('G C9');
  });

  it('decodifica entidades (nbsp, amp, decimal) e remove &#8203;', () => {
    expect(htmlToText('<b>a</b>&nbsp;b &amp; c&#8203;d')).toBe('a b & cd');
  });

  it('entidade desconhecida não quebra', () => {
    expect(htmlToText('<b>x</b>&foo;')).toBe('x&foo;');
  });

  it('normaliza CRLF para LF', () => {
    expect(htmlToText('a\r\nb')).toBe('a\nb');
  });
});
