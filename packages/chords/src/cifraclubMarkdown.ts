import { classifyBody } from './cifraclubLines';

/** Campos crus do Markdown do leitor. Quem interpreta é `formatCifraClub`. */
export interface MarkdownCifraFields {
  /** Valor depois de `Tom:` (negrito e marcadores de lista tirados); null se não achou. */
  tone: string | null;
  /** Valor depois de `Capotraste:`; null se não achou. */
  capo: string | null;
  /**
   * Trecho da cifra, como texto puro, com uma linha por linha do Markdown (acordes e letra preservados).
   * Começa na primeira linha de seção (`[Intro]`) ou de acordes; termina antes do primeiro rodapé
   * (`Composição:`, `Cifra Club`, etc.) ou de título. Null se não há nenhuma linha de acordes ou se
   * o leitor (Jina) avisou que a URL-alvo deu erro.
   */
  body: string | null;
}

const TONE = /^(?:[-*]\s+)?Tom:\s*(.+?)\s*$/i;
const CAPO = /^(?:[-*]\s+)?Capotraste:\s*(.+?)\s*$/i;
const PREAMBLE = /^(Title:|URL Source:|Markdown Content:)/i;
const FOOTER =
  /^(Composição|Compositor|Cifra Club|Enviada por|Veja também|Compartilhe|Tags?:|Confira)/i;
const HEADING = /^#{1,6}\s/;
// Aviso do Jina Reader (r.jina.ai) quando a URL-alvo deu erro: ele devolve 200 do mesmo jeito,
// com esta linha antes da página de erro do destino (ex.: shell de 404 do Cifra Club). Sem essa
// checagem, o classificador de linhas pode confundir nav/rodapé reais da página de erro com corpo.
const JINA_TARGET_ERROR = /^Warning: Target URL returned error \d+/im;

// Tira o que o Markdown acrescenta: negrito, títulos, citações e escapes (colchetes escapados pelo leitor).
function clean(raw: string): string {
  return raw
    .replace(/\*\*|__/g, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .replace(/\\([[\]()*_`#\\-])/g, '$1');
}

function isHeader(line: string): boolean {
  return TONE.test(line) || CAPO.test(line) || PREAMBLE.test(line.trim());
}

export function extractCifraFromMarkdown(markdown: string): MarkdownCifraFields {
  if (JINA_TARGET_ERROR.test(markdown)) return { tone: null, capo: null, body: null };

  const raw = markdown.split('\n').filter((line) => !/^\s*```/.test(line));
  const lines = raw.map(clean);

  const tone = lines.map((l) => TONE.exec(l)?.[1]).find((v) => v !== undefined) ?? null;
  const capo = lines.map((l) => CAPO.exec(l)?.[1]).find((v) => v !== undefined) ?? null;

  // Cabeçalho vira linha em branco para a classificação (senão `Tom: Ebm` parece acorde).
  // classifyBody resolve as linhas ambíguas (A/E sozinhos) pelo vizinho imediato.
  const kinds = classifyBody(lines.map((l) => (isHeader(l) ? '' : l))).map((c) => c.kind);
  const start = kinds.findIndex((k) => k === 'section' || k === 'chords');
  if (start === -1) return { tone, capo, body: null };

  // Fim: rodapé ou título markdown (linha que era `#` no original).
  let end = start + 1;
  while (end < lines.length && !FOOTER.test(lines[end]!.trim()) && !HEADING.test(raw[end]!)) {
    end++;
  }

  const body = lines.slice(start, end).join('\n').trimEnd();
  return { tone, capo, body };
}
