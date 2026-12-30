/**
 * Aviso do Jina Reader (r.jina.ai) quando a URL-alvo deu erro: ele devolve 200 do mesmo jeito,
 * com esta linha antes da página de erro do destino (ex.: shell de 404 do Cifra Club).
 */
const JINA_TARGET_ERROR = /^Warning: Target URL returned error \d+/im;

/** true quando o Jina devolveu o aviso de erro do alvo (HTTP 200 com a página de erro embutida). */
export function isJinaTargetError(text: string): boolean {
  return JINA_TARGET_ERROR.test(text);
}
