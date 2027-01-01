import { CifraClubError, extractCifraFromResponse, isCifraClubPageUrl } from '@cifras/chords';
import { PAGE_SOURCES, type PageSource, type PageSourceName } from './pageSources';

export interface FetchedPage {
  tone: string | null;
  capo: string | null;
  body: string; // sempre presente: uma fonte só vence com corpo
  source: PageSourceName; // quem venceu
}

export interface FetchPageDeps {
  fetch: typeof fetch;
  sources?: readonly PageSource[]; // padrão PAGE_SOURCES
  timeoutMs?: number; // por fonte; padrão 15_000
}

/**
 * Ordem: (1) fontes `primary`, uma a uma; (2) só se nenhuma venceu, fontes `fallback` em corrida.
 * "Vencer" = a resposta tem cifra, por `extractCifraFromResponse` (HTML ou Markdown). URL fora da allowlist
 * -> invalid-url, sem chamada. Nenhuma fonte válida -> unavailable.
 */
export async function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage> {
  if (!isCifraClubPageUrl(url)) throw new CifraClubError('invalid-url');
  const sources = deps.sources ?? PAGE_SOURCES;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  // 1. Primárias, uma a uma: só chama as fallbacks se nenhuma venceu.
  for (const src of sources.filter((s) => s.tier === 'primary')) {
    try {
      return await attempt(src, url, deps.fetch, undefined, timeoutMs);
    } catch (err) {
      // DIAGNÓSTICO TEMPORÁRIO (#215): sem isso, o erro real de uma fonte primária some
      // (a próxima fonte é tentada em silêncio); revela a causa raiz de um CI vermelho.
      console.error('[diag-fetchpage] fonte primária falhou:', src.name, err);
    }
  }
  // 2. Fallbacks em corrida: a primeira válida vence; as demais são canceladas.
  const shared = new AbortController();
  try {
    return await Promise.any(
      sources
        .filter((s) => s.tier === 'fallback')
        .map((s) => attempt(s, url, deps.fetch, shared.signal, timeoutMs)),
    );
  } catch {
    throw new CifraClubError('unavailable');
  } finally {
    shared.abort();
  }
}

async function attempt(
  src: PageSource,
  url: string,
  fetchFn: typeof fetch,
  cancel: AbortSignal | undefined,
  timeoutMs: number,
): Promise<FetchedPage> {
  const own = new AbortController();
  const timer = setTimeout(() => own.abort(), timeoutMs);
  const onCancel = () => own.abort();
  cancel?.addEventListener('abort', onCancel);
  try {
    const res = await fetchFn(src.buildUrl(url), { signal: own.signal, headers: src.headers });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const page = extractCifraFromResponse(await src.readBody(res));
    if (page.body === null) throw new Error('no-cifra');
    return { tone: page.tone, capo: page.capo, body: page.body, source: src.name };
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', onCancel);
  }
}
