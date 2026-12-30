import { isCifraClubPageUrl } from '@cifras/chords';

export interface CifraClubCandidate {
  title: string; // nome da música; nunca vazio
  artist: string; // artista; string vazia quando a linha não traz
  url: string; // `https://www.cifraclub.com.br/<caminho>`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;

const URL_RE = /https?:\/\/[^\s)\]>"'`]+/;
const TRAILING_PUNCT = /[.,;:]+$/;
// Primeira coluna que é rótulo de item: `ITEM`, número puro (`2`) ou prefixo de lista (`1. Link`).
const ITEM_COLUMN = /^(item|\d+|\d+[.)]\s.*)$/i;

/**
 * Lê o texto do modelo linha a linha, em formato de tabela: `ITEM | Nome | Artista | URL`.
 * - tira `*`, crases e os `|` das pontas da linha (tabela markdown);
 * - acha a URL por regex e tira pontuação final, então aceita URL dentro de link markdown ou seguida de `)`/`>`;
 * - nome e artista são as colunas depois da coluna ITEM, por posição (uma coluna vazia descarta a linha);
 * - host normalizado: a URL devolvida é sempre `https://www.cifraclub.com.br/<caminho>`, e o dedupe é pelo caminho;
 * - descarta linha sem URL, URL fora da allowlist, nome vazio, caminho repetido.
 * Devolve até MAX_CANDIDATES, na ordem do texto. Texto sem nenhuma linha válida devolve [] (válido).
 */
export function parseGeminiCandidates(text: string): CifraClubCandidate[] {
  const out: CifraClubCandidate[] = [];
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    if (out.length >= MAX_CANDIDATES) break;
    const candidate = parseLine(line);
    if (!candidate) continue;
    const path = new URL(candidate.url).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    out.push(candidate);
  }
  return out;
}

function parseLine(line: string): CifraClubCandidate | null {
  const cells = line
    .replace(/[*`]/g, '')
    .split('|')
    .map((c) => c.trim());
  while (cells.length && cells[0] === '') cells.shift();
  while (cells.length && cells[cells.length - 1] === '') cells.pop();
  if (cells.length && ITEM_COLUMN.test(cells[0]!)) cells.shift();

  let url: string | null = null;
  const texts: string[] = [];
  for (const cell of cells) {
    const m = URL_RE.exec(cell);
    if (m && url === null) {
      const cleaned = m[0].replace(TRAILING_PUNCT, '');
      if (isCifraClubPageUrl(cleaned)) url = cleaned;
      else return null;
    }
    // Célula com URL: sobra só o texto do link markdown (`[Título](url)` -> `Título`).
    texts.push(
      m
        ? cell
            .replace(m[0], '')
            .replace(/[[\]()<>]/g, '')
            .trim()
        : cell,
    );
  }
  if (url === null) return null;

  const title = texts[0] ?? '';
  if (title === '') return null;
  const artist = texts[1] ?? '';
  return {
    title,
    artist,
    url: `https://www.cifraclub.com.br${new URL(url).pathname}`,
  };
}
