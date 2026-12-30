import { CifraClubError } from './cifraclubErrors';
import { isCifraClubPageUrl } from './cifraclubPage';

export interface CifraClubCandidate {
  title: string;  // nome da música; nunca vazio
  artist: string; // nome do artista; nunca vazio
  url: string;    // `https://www.cifraclub.com.br/<artist>/<song>/`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;
export const MAX_QUERY_LENGTH = 100;

const MIN_QUERY_LENGTH = 2;
const SLUG = /^[a-z0-9._-]+$/i;
const PUSH_PREFIX = 'self.__next_f.push([1,"';
const SONGS_KEY = '"songs":';
const CIFRACLUB_ORIGIN = 'https://www.cifraclub.com.br';

/** Trim, colapsa espaços. Menos de 2 ou mais de MAX_QUERY_LENGTH caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string {
  const query = raw.trim().replace(/\s+/g, ' ');
  if (query.length < MIN_QUERY_LENGTH || query.length > MAX_QUERY_LENGTH) {
    throw new CifraClubError('invalid-query');
  }
  return query;
}

/** `https://www.cifraclub.com.br/?q=<query codificada>`. A query já deve estar normalizada. */
export function cifraClubSearchTarget(query: string): string {
  return `${CIFRACLUB_ORIGIN}/?q=${encodeURIComponent(query)}`;
}

/** Passagem 1: lê o literal JS (ainda escapado) a partir de `start`; null se não fecha. */
function readJsLiteral(text: string, start: number): string | null {
  let i = start;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
    } else if (ch === '"') {
      return text.slice(start, i);
    } else {
      i += 1;
    }
  }
  return null;
}

/** Passagem 2: recorta o array JSON que segue `"songs":`; null se não fecha. */
function sliceSongsArray(decoded: string): string | null {
  const k = decoded.indexOf(SONGS_KEY);
  if (k < 0) return null;
  const open = k + SONGS_KEY.length; // posição do `[`
  let depth = 0;
  let inString = false;
  for (let i = open; i < decoded.length; i += 1) {
    const ch = decoded[i];
    if (inString) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '[' || ch === '{') {
      depth += 1;
    } else if (ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) return decoded.slice(open, i + 1);
    }
  }
  return null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG.test(value);
}

/** Normaliza um item do array; null se não serve (descartado em silêncio). */
function toCandidate(item: unknown): CifraClubCandidate | null {
  if (typeof item !== 'object' || item === null) return null;
  const song = item as { name?: unknown; url?: unknown; artist?: unknown };
  const artist = song.artist as { name?: unknown; url?: unknown } | null | undefined;
  if (!isNonEmptyString(song.name) || !isSlug(song.url)) return null;
  if (typeof artist !== 'object' || artist === null) return null;
  if (!isNonEmptyString(artist.name) || !isSlug(artist.url)) return null;
  const url = `${CIFRACLUB_ORIGIN}/${artist.url}/${song.url}/`;
  if (!isCifraClubPageUrl(url)) return null;
  return { title: song.name, artist: artist.name, url };
}

/** Uma ocorrência de push: devolve o array de candidatos, ou null se esta ocorrência não serve. */
function parsePush(text: string, prefixAt: number): CifraClubCandidate[] | null {
  try {
    const start = prefixAt + PUSH_PREFIX.length;
    const literal = readJsLiteral(text, start);
    if (literal === null) return null;
    const decoded = JSON.parse(`"${literal}"`) as string;
    const slice = sliceSongsArray(decoded);
    if (slice === null) return null;
    const arr: unknown = JSON.parse(slice);
    if (!Array.isArray(arr)) return null;
    const seen = new Set<string>();
    const out: CifraClubCandidate[] = [];
    for (const item of arr) {
      const candidate = toCandidate(item);
      if (candidate === null || seen.has(candidate.url)) continue;
      seen.add(candidate.url);
      out.push(candidate);
      if (out.length === MAX_CANDIDATES) break;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Lê o texto cru da resposta do Jina em modo HTML da página de busca. Nunca lança.
 *
 * O payload RSC aparece como `self.__next_f.push([1,"<literal JS>"])`, com dois níveis de escape:
 * o literal JS (externo) e o JSON dentro dele, onde está `"songs":[...]`. As duas passagens desfazem
 * um nível cada vez. Para cada ocorrência do prefixo, em ordem; falha numa ocorrência -> próxima.
 * Nenhuma ocorrência válida -> [].
 * Limites conhecidos: forma sem o wrapper `self.__next_f.push` ou sem escape não é suportada, cai em [] (R-B1);
 * array partido entre dois `push` também cai em [] (R-B5).
 */
export function parseCifraClubSearch(text: string): CifraClubCandidate[] {
  try {
    let at = text.indexOf(PUSH_PREFIX);
    while (at >= 0) {
      const result = parsePush(text, at);
      if (result !== null) return result;
      at = text.indexOf(PUSH_PREFIX, at + PUSH_PREFIX.length);
    }
    return [];
  } catch {
    return [];
  }
}
