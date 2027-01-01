import { describe, expect, it } from 'vitest';
import { classifyBody, classifyLine } from './cifraclubLines';

describe('classifyLine', () => {
  it('acordes em linha com espaços viram chords', () => {
    expect(classifyLine('G  C9  Em7  D').kind).toBe('chords');
  });

  it('acordes entre parênteses viram chords', () => {
    expect(classifyLine('( G  C9  Em7  D )').kind).toBe('chords');
  });

  it('seção com acordes depois vira section, com text igual à linha', () => {
    const line = classifyLine('[Intro] G  C9  Em7  D');
    expect(line.kind).toBe('section');
    expect(line.text).toBe('[Intro] G  C9  Em7  D');
  });

  it('seção simples vira section', () => {
    expect(classifyLine('[Refrão 1]').kind).toBe('section');
  });

  it('acorde entre colchetes não é seção', () => {
    expect(classifyLine('[Am]').kind).toBe('chords');
  });

  it('letra vira lyric', () => {
    expect(classifyLine('Agora eu volto com frutos').kind).toBe('lyric');
  });

  it('E seguido de palavras é letra, não ambíguo', () => {
    const line = classifyLine('E ainda estou aprendendo');
    expect(line.kind).toBe('lyric');
    expect(line.ambiguous).toBe(false);
  });

  it('indentação inicial é preservada no text', () => {
    const line = classifyLine('  Há uma nova canção');
    expect(line.kind).toBe('lyric');
    expect(line.text).toBe('  Há uma nova canção');
  });

  it('(2x) e x2 viram label', () => {
    expect(classifyLine('(2x)').kind).toBe('label');
    expect(classifyLine('x2').kind).toBe('label');
  });

  it('rótulo com dois-pontos seguido de acordes vira chords', () => {
    expect(classifyLine('Intro: G D').kind).toBe('chords');
  });

  it('"Afinação:" é sempre label, mesmo com letras soltas que parecem acorde', () => {
    expect(classifyLine('Afinação: D A D G A D').kind).toBe('label');
    expect(classifyLine('afinação: E A D G B E').kind).toBe('label');
  });

  it('linha vazia e só espaços viram blank', () => {
    expect(classifyLine('').kind).toBe('blank');
    expect(classifyLine('   ').kind).toBe('blank');
  });

  it('sílabas com acento não casam com acorde', () => {
    expect(classifyLine('Dó Mi').kind).toBe('lyric');
  });
});

describe('classifyBody', () => {
  it('A com letra logo abaixo vira chords ambíguo', () => {
    const [a] = classifyBody(['A', '  Estou sonhando']);
    expect(a!.kind).toBe('chords');
    expect(a!.ambiguous).toBe(true);
  });

  it('E com linha de baixo vazia continua lyric ambíguo', () => {
    const [e] = classifyBody(['E', '', '  Vamos']);
    expect(e!.kind).toBe('lyric');
    expect(e!.ambiguous).toBe(true);
  });

  it('(E) é tratado como E: vira chords ambíguo com letra embaixo', () => {
    const [e] = classifyBody(['(E)', '  Oi']);
    expect(e!.kind).toBe('chords');
    expect(e!.ambiguous).toBe(true);
  });

  it('(A) é tratado como A: vira chords ambíguo com letra embaixo', () => {
    const [a] = classifyBody(['(A)', '  Oi']);
    expect(a!.kind).toBe('chords');
    expect(a!.ambiguous).toBe(true);
  });

  it('dois acordes na mesma linha não são ambíguos', () => {
    const [line] = classifyBody(['A                    E', '  Oi']);
    expect(line!.kind).toBe('chords');
    expect(line!.ambiguous).toBe(false);
  });

  it('E com letra na linha de baixo como vizinha imediata (não vazia) vira chords', () => {
    const lines = classifyBody(['  Vou com E', '', 'E', '  Somos']);
    expect(lines[2]!.kind).toBe('chords');
  });

  it('limite pinado: E seguido de letra vira chords mesmo se a letra for a palavra "E"', () => {
    const [e] = classifyBody(['E', '  Estou aqui']);
    expect(e!.kind).toBe('chords');
  });
});
