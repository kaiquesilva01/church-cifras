import { extractCifraClubPage, type CifraClubPageFields } from './cifraclubPage';
import { extractCifraFromMarkdown } from './cifraclubMarkdown';

/**
 * Tenta os dois formatos na mesma resposta, sem precisar saber de antemão qual fonte devolve qual.
 * HTML primeiro (exige `<pre>` da página); se não achou, Markdown. Body null = resposta sem cifra.
 */
export function extractCifraFromResponse(text: string): CifraClubPageFields {
  const html = extractCifraClubPage(text);
  if (html.body !== null) return html;
  const md = extractCifraFromMarkdown(text);
  return { tone: md.tone, capo: md.capo, body: md.body };
}
