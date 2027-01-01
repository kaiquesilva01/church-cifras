import {
  CifraClubError,
  cifraClubSearchTarget,
  normalizeQuery,
  parseCifraClubSearch,
  type CifraClubCandidate,
} from '@cifras/chords';

export interface SearchCifraClubDeps {
  fetch: typeof fetch;
  timeoutMs?: number; // padrão 15_000
}

/**
 * Busca por nome no Cifra Club, pela API Solr pública que a própria caixa de busca do site usa
 * (CORS liberado, sem o bloqueio que a página `/?q=` tem para tráfego automatizado, por isso sem
 * proxy). Não usa `AbortSignal.timeout` (F11, jsdom). Erro de rede, timeout ou HTTP não-2xx -> unavailable.
 */
export async function searchCifraClub(
  rawQuery: string,
  deps: SearchCifraClubDeps,
): Promise<CifraClubCandidate[]> {
  const query = normalizeQuery(rawQuery);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 15_000);
  try {
    const res = await deps.fetch(cifraClubSearchTarget(query), { signal: controller.signal });
    if (!res.ok) throw new CifraClubError('unavailable', res.status);
    const text = await res.text();
    return parseCifraClubSearch(text);
  } catch (err) {
    if (err instanceof CifraClubError) throw err;
    throw new CifraClubError('unavailable');
  } finally {
    clearTimeout(timer);
  }
}
