import { parseChord } from './chord';
import { classifyBody, stripBrackets } from './cifraclubLines';

export interface CifraTextStats {
  /** Tokens de acorde nas linhas de acorde (kind 'chords'). Linhas de letra, rótulos e seções não contam. */
  chordCount: number;
  /** Linhas de letra (kind 'lyric'), sem espaços nas pontas, unidas por '\n'. Sem seções, rótulos nem linhas de acorde. */
  lyrics: string;
}

/** Corpo de cifra em texto (sem cabeçalho): conta acordes e extrai a letra. Aceita `\r\n` e `\n`. */
export function cifraTextStats(text: string): CifraTextStats {
  const rawLines = text.split(/\r?\n/);
  let chordCount = 0;
  const lyrics: string[] = [];
  for (const line of classifyBody(rawLines)) {
    if (line.kind === 'chords') {
      chordCount += line.text
        .trim()
        .split(/\s+/)
        .filter((token) => parseChord(stripBrackets(token)) !== null).length;
    } else if (line.kind === 'lyric') {
      lyrics.push(line.text.trim());
    }
  }
  return { chordCount, lyrics: lyrics.join('\n') };
}
