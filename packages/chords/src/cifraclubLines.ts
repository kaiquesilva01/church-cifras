import { parseChord } from './chord';

export type LineKind = 'blank' | 'section' | 'chords' | 'label' | 'lyric';

export interface ClassifiedLine {
  kind: LineKind;
  /** Sem espaços à direita. A indentação fica (alinhamento acorde/sílaba). */
  text: string;
  /** Linha de uma só letra A/E: a classificação depende da linha de baixo (ver classifyBody). */
  ambiguous: boolean;
}

const AMBIGUOUS_CHORDS = new Set(['A', 'E']);
const SECTION = /^\[([^\]]+)\]/;
const COUNTER = /^(\d+x|x\d+)$/i;
const PUNCTUATION = /^[-–|/]+$/;
const LABEL_WORD = /^\p{L}+:$/u;
const TUNING_LABEL = /^Afina(ç|c)ão:/iu;

type TokenKind = 'chord' | 'label' | 'word';

// Tira parênteses e colchetes das pontas: `(G` -> `G`, `[Am]` -> `Am`, `(E)` -> `E`.
export function stripBrackets(token: string): string {
  return token.replace(/^[([]+/, '').replace(/[)\]]+$/, '');
}

function classifyToken(token: string): TokenKind {
  if (parseChord(token)) return 'chord';
  const core = stripBrackets(token);
  if (core === '' || PUNCTUATION.test(core) || COUNTER.test(core) || LABEL_WORD.test(core)) {
    return 'label';
  }
  return parseChord(core) ? 'chord' : 'word';
}

export function classifyLine(raw: string): ClassifiedLine {
  const text = raw.trimEnd();
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'blank', text: '', ambiguous: false };
  const section = SECTION.exec(trimmed);
  if (section && parseChord(section[1]!) === null) {
    return { kind: 'section', text, ambiguous: false };
  }
  // "Afinação: D A D G A D" descreve a afinação do violão, não uma progressão: as letras soltas
  // batem com nota (chord de uma letra só), mas a linha inteira é metadado, não acorde.
  if (TUNING_LABEL.test(trimmed)) return { kind: 'label', text, ambiguous: false };
  const tokens = trimmed.split(/\s+/);
  const kinds = tokens.map(classifyToken);
  if (kinds.includes('word')) return { kind: 'lyric', text, ambiguous: false };
  const chords = tokens.filter((_, i) => kinds[i] === 'chord');
  if (chords.length === 0) return { kind: 'label', text, ambiguous: false };
  if (chords.length === 1 && AMBIGUOUS_CHORDS.has(stripBrackets(chords[0]!))) {
    return { kind: 'lyric', text, ambiguous: true };
  }
  return { kind: 'chords', text, ambiguous: false };
}

// Linha ambígua vira acorde só quando a linha de baixo é letra (acorde fica acima da letra).
// Vizinho imediato, não "próximo não vazio": acorde e letra são vizinhos diretos na cifra.
export function classifyBody(rawLines: string[]): ClassifiedLine[] {
  const lines = rawLines.map(classifyLine);
  lines.forEach((line, i) => {
    if (line.ambiguous) line.kind = lines[i + 1]?.kind === 'lyric' ? 'chords' : 'lyric';
  });
  return lines;
}
