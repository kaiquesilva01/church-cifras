import { extractCifraClubPage, type CifraClubPageFields } from './cifraclubPage';
import { extractCifraFromMarkdown } from './cifraclubMarkdown';
import { isJinaTargetError } from './cifraclubJina';

/**
 * Tenta os dois formatos na mesma resposta, sem precisar saber de antemão qual fonte devolve qual.
 * HTML primeiro (exige `<pre>` da página); se não achou, Markdown. Body null = resposta sem cifra.
 */
export function extractCifraFromResponse(text: string): CifraClubPageFields {
  // Página de erro do Jina embutida: não é cifra, mesmo que tenha `<pre>` de página.
  if (isJinaTargetError(text)) return { tone: null, capo: null, body: null };
  const html = extractCifraClubPage(text);
  if (html.body !== null) return html;
  const md = extractCifraFromMarkdown(text);
  return { tone: md.tone, capo: md.capo, body: md.body };
}
