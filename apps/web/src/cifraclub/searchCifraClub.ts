import {
  CifraClubError,
  cifraClubSearchTarget,
  isJinaTargetError,
  normalizeQuery,
  parseCifraClubSearch,
  type CifraClubCandidate,
} from '@cifras/chords';
import { JINA_SOURCE } from './pageSources';

export interface SearchCifraClubDeps {
  fetch: typeof fetch;
  timeoutMs?: number; // padrão 15_000
}

/**
 * Busca por nome no CifraClub, pela fonte Jina em modo HTML. Não usa `AbortSignal.timeout`
 * (F11, jsdom). Erro de rede, timeout, HTTP não-2xx ou aviso de erro do Jina -> unavailable.
 */
export async function searchCifraClub(
  rawQuery: string,
  deps: SearchCifraClubDeps,
): Promise<CifraClubCandidate[]> {
  const query = normalizeQuery(rawQuery);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 15_000);
  try {
    const res = await deps.fetch(JINA_SOURCE.buildUrl(cifraClubSearchTarget(query)), {
      signal: controller.signal,
      headers: JINA_SOURCE.headers,
    });
    if (!res.ok) throw new CifraClubError('unavailable', res.status);
    const text = await res.text();
    if (isJinaTargetError(text)) throw new CifraClubError('unavailable');
    return parseCifraClubSearch(text);
  } catch (err) {
    // DIAGNÓSTICO TEMPORÁRIO (#215): o catch abaixo troca o erro real por um genérico;
    // isso revela a causa raiz de um CI vermelho sem Playwright local disponível.
    console.error('[diag-search] erro real antes do unavailable:', err);
    if (err instanceof CifraClubError) throw err;
    throw new CifraClubError('unavailable');
  } finally {
    clearTimeout(timer);
  }
}
