import { parseChord, transposeChord } from './chord';
import { classifyLine } from './cifraclubLines';
import type { ClassifiedLine } from './cifraclubLines';
import { KEY_OPTIONS, parseKey } from './keys';
import type { Key } from './keys';

const CAPO_CASA = /^(\d{1,2})\s*[ªº]?\s*casa$/i;
const MAX_CAPO = 12;
const SHAPE_NOTE = /\(com forma de ([A-G][#b]?m?)\)/;
const TOKEN = /\S+/g;
const BRACKETS = /^([([]*)(.*?)([)\]]*)$/;

/** "3ª casa" -> 3. Sem linha de capotraste (null) vale 0. Texto que não é "Nª casa" (ou N > 12) -> null. */
export function capoSemitones(capo: string | null): number | null {
  if (capo === null) return 0;
  const match = CAPO_CASA.exec(capo.trim());
  if (!match) return null;
  const casas = Number(match[1]);
  return casas <= MAX_CAPO ? casas : null;
}

/** "Bb (com forma de G)" -> tom G. Sem a expressão (ou sem tom), null. */
export function shapeKeyFromTone(tone: string | null): Key | null {
  const match = tone === null ? null : SHAPE_NOTE.exec(tone);
  return match ? parseKey(match[1]!) : null;
}

// Um token: acorde inteiro (`G/B`, `(A9)`, `C7(b9)`) ou acorde com colchete solto (`[Am`, `G)`).
function transposeToken(token: string, semitones: number, target: Key): string {
  const whole = parseChord(token);
  if (whole) return transposeChord(whole, semitones, target);
  const [, open = '', core = '', close = ''] = BRACKETS.exec(token) ?? [];
  const chord = parseChord(core);
  return chord ? `${open}${transposeChord(chord, semitones, target)}${close}` : token;
}

/**
 * Troca os acordes de um texto de linha e mantém a coluna de cada token quando há espaço:
 * o token só anda para a direita se o novo encostaria no seguinte (com um espaço de folga).
 * A indentação inicial fica. O resultado não tem espaço no fim, como ClassifiedLine.text.
 */
export function transposeChordText(text: string, semitones: number, target: Key): string {
  let out = '';
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index!;
    const column = out === '' ? start : Math.max(start, out.length + 1);
    out += ' '.repeat(column - out.length) + transposeToken(match[0], semitones, target);
  }
  return out;
}

export interface RemoveCapoInput {
  /** Texto do capotraste do cabeçalho ("3ª casa"); null quando a cifra não tem a linha. */
  capo: string | null;
  /** Tom em que as formas estão escritas no corpo: G em "Bb (com forma de G)". */
  shapeKey: Key;
  /** Linhas classificadas do corpo: `formatCifraClub(...).lines` ou `collapseRepeats(...).lines`. */
  lines: ClassifiedLine[];
}

export interface RemoveCapoResult {
  /** Tom soante, sem capotraste. Vai para o `<select>` do formulário (#215). */
  key: Key;
  /** Semitons somados aos acordes (0 sem capotraste). */
  semitones: number;
  /** Linhas com os acordes transpostos; os demais tipos e a ambiguidade ficam iguais. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo, sem cabeçalho Tom/Capotraste. */
  text: string;
}

const SECTION_HEAD = /^(\s*\[[^\]]+\])(.*)$/;

// Tom `shape` deslocado N semitons, com a grafia da tabela do tom (Bb, não A#).
function keyAt(shape: Key, semitones: number): Key {
  const tonicPc = (shape.tonicPc + semitones) % 12;
  const names = shape.minor ? KEY_OPTIONS.minor : KEY_OPTIONS.major;
  return parseKey(names[tonicPc]!)!;
}

// Seção com acordes depois do colchete ("[Intro] G  C9"): só a parte depois do colchete muda,
// e só quando ela é de acordes (ou um A/E sozinho, ambíguo). Letra depois do colchete fica.
function transposeLine(line: ClassifiedLine, semitones: number, target: Key): ClassifiedLine {
  if (line.kind === 'chords') {
    return { ...line, text: transposeChordText(line.text, semitones, target) };
  }
  const parts = line.kind === 'section' ? SECTION_HEAD.exec(line.text) : null;
  if (parts) {
    const [, head = '', tail = ''] = parts;
    const tailLine = classifyLine(tail);
    if (tailLine.kind === 'chords' || tailLine.ambiguous) {
      return { ...line, text: head + transposeChordText(tail, semitones, target) };
    }
  }
  return { ...line };
}

/** null quando `capo` não é reconhecido: quem chama decide o que mostrar. */
export function removeCapo(input: RemoveCapoInput): RemoveCapoResult | null {
  const semitones = capoSemitones(input.capo);
  if (semitones === null) return null;
  const key = keyAt(input.shapeKey, semitones);
  const lines =
    semitones === 0
      ? input.lines.map((line) => ({ ...line }))
      : input.lines.map((line) => transposeLine(line, semitones, key));
  return { key, semitones, lines, text: lines.map((line) => line.text).join('\n') };
}

export interface ShapeKeyResult {
  /** Tom em que os acordes estão escritos (as formas). */
  shapeKey: Key;
  /** true: veio do tom do cabeçalho, sem "(com forma de X)". */
  assumed: boolean;
}

/** Com "(com forma de X)" no tom -> X (assumed false). Sem a expressão -> headerKey (assumed true). Nada -> null. */
export function resolveShapeKey(tone: string | null, headerKey: Key | null): ShapeKeyResult | null {
  const fromTone = shapeKeyFromTone(tone);
  if (fromTone) return { shapeKey: fromTone, assumed: false };
  if (headerKey) return { shapeKey: headerKey, assumed: true };
  return null;
}
