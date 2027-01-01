import { describe, expect, it } from 'vitest';
import {
  capoSemitones,
  removeCapo,
  resolveShapeKey,
  shapeKeyFromTone,
  transposeChordText,
} from './cifraclubCapo';
import { formatCifraClub } from './cifraclub';
import { classifyBody } from './cifraclubLines';
import { parseKey } from './keys';
import { BODY, CAPO, TONE } from './__tests__/cifraclubCapoFixtures';

const key = (name: string) => parseKey(name)!;

describe('capoSemitones', () => {
  it('lê o número ordinal da casa', () => {
    expect(capoSemitones('1ª casa')).toBe(1);
    expect(capoSemitones('3ª casa')).toBe(3);
    expect(capoSemitones('3º casa')).toBe(3);
    expect(capoSemitones('12ª casa')).toBe(12);
  });

  it('sem linha de capotraste (null) vale zero', () => {
    expect(capoSemitones(null)).toBe(0);
  });

  it('texto que não é casa, ou casa acima de 12, não é reconhecido', () => {
    expect(capoSemitones('Capo 3')).toBeNull();
    expect(capoSemitones('13ª casa')).toBeNull();
    expect(capoSemitones('')).toBeNull();
  });
});

describe('shapeKeyFromTone', () => {
  it('lê o tom das formas de "(com forma de X)"', () => {
    const shape = shapeKeyFromTone('Bb (com forma de G)');
    expect(shape?.name).toBe('G');
    expect(shape?.minor).toBe(false);
  });

  it('sem a expressão, ou sem tom, devolve null', () => {
    expect(shapeKeyFromTone('G')).toBeNull();
    expect(shapeKeyFromTone(null)).toBeNull();
  });
});

describe('transposeChordText', () => {
  const bb = key('Bb');

  it('soma os semitons e grafa pelo tom de destino', () => {
    expect(transposeChordText('G', 3, bb)).toBe('Bb');
    expect(transposeChordText('C9', 3, bb)).toBe('Eb9');
    expect(transposeChordText('Em7', 3, bb)).toBe('Gm7');
    expect(transposeChordText('D', 3, bb)).toBe('F');
  });

  it('mantém a coluna de cada acorde quando há espaço', () => {
    expect(transposeChordText('G'.padEnd(20) + 'C9', 3, bb)).toBe('Bb'.padEnd(20) + 'Eb9');
  });

  it('empurra o acorde seguinte só o necessário, com um espaço de folga', () => {
    expect(transposeChordText('C9 G', 3, bb)).toBe('Eb9 Bb');
    expect(transposeChordText('Intro: G D', 3, bb)).toBe('Intro: Bb F');
  });

  it('preserva a indentação inicial', () => {
    expect(transposeChordText('  G', 3, bb)).toBe('  Bb');
  });

  it('acorde entre parênteses ou colchetes mantém o invólucro', () => {
    expect(transposeChordText('(G)', 3, bb)).toBe('(Bb)');
    expect(transposeChordText('[Am]', 3, bb)).toBe('[Cm]');
    expect(transposeChordText('(G', 3, bb)).toBe('(Bb');
  });

  it('acorde com baixo e qualidade com parênteses', () => {
    expect(transposeChordText('G/B', 3, bb)).toBe('Bb/D');
    expect(transposeChordText('C7(b9)', 3, bb)).toBe('Eb7(b9)');
  });

  it('tokens que não são acorde ficam como estão', () => {
    expect(transposeChordText('(2x)', 3, bb)).toBe('(2x)');
    expect(transposeChordText('x2 | - Intro:', 3, bb)).toBe('x2 | - Intro:');
  });

  it('texto vazio ou só espaços vira texto vazio', () => {
    expect(transposeChordText('', 3, bb)).toBe('');
    expect(transposeChordText('   ', 3, bb)).toBe('');
  });
});

// Saída esperada de BODY com D -> E (+2). Linha de acordes: coluna preservada (padEnd).
const EXPECTED_TEXT = [
  '[Entrada] E  B  C#m7 A',
  '',
  'E'.padEnd(18) + 'B',
  '  Rio manso passa perto da janela',
  'C#m7'.padEnd(18) + 'A',
  '  Levo a luz que a manhã deixou',
  '',
  'B',
  '  Canto baixo pra não acordar',
].join('\n');

describe('removeCapo', () => {
  const lines = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY }).lines;

  it('capotraste 2ª casa com formas em D: tom soante E, +2 semitons, texto esperado', () => {
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(r?.semitones).toBe(2);
    expect(r?.key.name).toBe('E');
    expect(r?.text).toBe(EXPECTED_TEXT);
  });

  it('o tom soante bate com o tom do cabeçalho quando ele traz "(com forma de X)"', () => {
    const shape = shapeKeyFromTone(TONE);
    const r = removeCapo({ capo: CAPO, shapeKey: shape!, lines });
    expect(r?.key.name).toBe(formatCifraClub({ tone: TONE, capo: CAPO, body: BODY }).key?.name);
  });

  it('sem capotraste: 0 semitons, tom igual às formas, linhas iguais e em cópia', () => {
    const r = removeCapo({ capo: null, shapeKey: key('D'), lines });
    expect(r?.semitones).toBe(0);
    expect(r?.key.name).toBe('D');
    expect(r?.lines).toEqual(lines);
    expect(r?.lines).not.toBe(lines);
  });

  it('capotraste não reconhecido devolve null, sem remover em silêncio', () => {
    expect(removeCapo({ capo: 'Capo 2', shapeKey: key('D'), lines })).toBeNull();
  });

  it('letra, rótulo e linha em branco não mudam; os tipos de linha também não', () => {
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(r?.lines.map((l) => l.kind)).toEqual(lines.map((l) => l.kind));
    const lyrics = (ls: typeof lines) => ls.filter((l) => l.kind === 'lyric').map((l) => l.text);
    expect(lyrics(r!.lines)).toEqual(lyrics(lines));
  });

  it('seção com letra depois do colchete não tem a letra transposta', () => {
    const ponte = classifyBody(['[Ponte] A vida passa']);
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines: ponte });
    expect(r?.lines[0]?.text).toBe('[Ponte] A vida passa');
  });

  it('seção com acorde solto depois do colchete é transposta (A/E ambíguo incluído)', () => {
    const intro = classifyBody(['[Intro] E']);
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines: intro });
    expect(r?.lines[0]?.text).toBe('[Intro] F#');
  });

  it('seção Intro com acordes: capotraste 3ª casa, formas em G, coluna do D preservada', () => {
    const intro = classifyBody(['[Intro] A  F9  Bm7  E']);
    const r = removeCapo({ capo: '3ª casa', shapeKey: key('G'), lines: intro });
    expect(r?.key.name).toBe('Bb');
    expect(r?.lines[0]?.text).toBe('[Intro] C  Ab9 Dm7  G');
  });

  it('não muda a entrada', () => {
    const snapshot = JSON.parse(JSON.stringify(lines));
    removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(lines).toEqual(snapshot);
  });
});

describe('resolveShapeKey', () => {
  it('com "(com forma de X)" no tom, usa X e não é suposição', () => {
    expect(resolveShapeKey('Bb (com forma de G)', key('Bb'))).toEqual({
      shapeKey: key('G'),
      assumed: false,
    });
  });

  it('sem a expressão, usa o tom do cabeçalho e marca como suposição', () => {
    expect(resolveShapeKey('G', key('G'))).toEqual({ shapeKey: key('G'), assumed: true });
  });

  it('sem tom e sem cabeçalho, null', () => {
    expect(resolveShapeKey(null, null)).toBeNull();
  });

  it('expressão sem cabeçalho de tom ainda usa a expressão', () => {
    expect(resolveShapeKey('Bb (com forma de G)', null)).toEqual({
      shapeKey: key('G'),
      assumed: false,
    });
  });
});
