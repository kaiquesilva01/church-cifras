import { CifraClubError } from './cifraclubErrors';
import { isCifraClubPageUrl } from './cifraclubPage';

export interface CifraClubCandidate {
  title: string; // nome da música; nunca vazio
  artist: string; // nome do artista; nunca vazio
  url: string; // `https://www.cifraclub.com.br/<artist>/<song>/`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;
export const MAX_QUERY_LENGTH = 100;

const MIN_QUERY_LENGTH = 2;
const SLUG = /^[a-z0-9._-]+$/i;
const CIFRACLUB_ORIGIN = 'https://www.cifraclub.com.br';
// Busca real por trás da caixa de busca do próprio Cifra Club: Solr público (CORS liberado para
// qualquer origem), sem o bloqueio que a página `/?q=` tem para tráfego automatizado. A página
// `/?q=` devolve sempre a mesma vitrine de "músicas em alta", sem relação com a consulta (confirmado
// com três buscas diferentes devolvendo os mesmos 10 resultados), por isso não é usada para buscar.
const SOLR_SEARCH_URL = 'https://solr.sscdn.co/cc/c7/';

/** Trim, colapsa espaços. Menos de 2 ou mais de MAX_QUERY_LENGTH caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string {
  const query = raw.trim().replace(/\s+/g, ' ');
  if (query.length < MIN_QUERY_LENGTH || query.length > MAX_QUERY_LENGTH) {
    throw new CifraClubError('invalid-query');
  }
  return query;
}

/** URL do Solr com a query já normalizada codificada em `q`. `wt=json` é explícito: sem ele a
 * resposta já vem em JSON hoje, mas não custa fixar o formato que o parser exige. */
export function cifraClubSearchTarget(query: string): string {
  return `${SOLR_SEARCH_URL}?q=${encodeURIComponent(query)}&wt=json`;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG.test(value);
}

/** Normaliza um doc do Solr; null se não serve (descartado em silêncio). */
function toCandidate(doc: unknown): CifraClubCandidate | null {
  if (typeof doc !== 'object' || doc === null) return null;
  const d = doc as { txt?: unknown; url?: unknown; art?: unknown; dns?: unknown };
  if (!isNonEmptyString(d.txt) || !isSlug(d.url)) return null;
  if (!isNonEmptyString(d.art) || !isSlug(d.dns)) return null;
  const url = `${CIFRACLUB_ORIGIN}/${d.dns}/${d.url}/`;
  if (!isCifraClubPageUrl(url)) return null;
  return { title: d.txt, artist: d.art, url };
}

/**
 * Lê a resposta JSON do Solr (`{"response":{"docs":[{"txt","url","art","dns",...}]}}`). Nunca lança:
 * JSON inválido ou formato inesperado (sem `response.docs`, ou não é array) -> lista vazia.
 */
export function parseCifraClubSearch(text: string): CifraClubCandidate[] {
  try {
    const data = JSON.parse(text) as { response?: { docs?: unknown } };
    const docs = data.response?.docs;
    if (!Array.isArray(docs)) return [];
    const seen = new Set<string>();
    const out: CifraClubCandidate[] = [];
    for (const doc of docs) {
      const candidate = toCandidate(doc);
      if (candidate === null || seen.has(candidate.url)) continue;
      seen.add(candidate.url);
      out.push(candidate);
      if (out.length === MAX_CANDIDATES) break;
    }
    return out;
  } catch {
    return [];
  }
}
