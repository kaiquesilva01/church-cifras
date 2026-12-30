/** Três campos crus do HTML da página de cifra. Quem interpreta é `formatCifraClub`. */
export interface CifraClubPageFields {
  /** innerHTML do botão `data-anchor="--chord-tone"`; null se não existe. */
  tone: string | null;
  /** innerHTML do botão `data-anchor="--chord-capo"`; null se a página não tem a linha. */
  capo: string | null;
  /** innerHTML do primeiro `<pre>` depois de `id="chordPage"`; null se não achou. */
  body: string | null;
}

const HOSTS = new Set(['www.cifraclub.com.br', 'cifraclub.com.br']);
const TONE_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-tone["'][^>]*>([\s\S]*?)<\/button>/i;
const CAPO_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-capo["'][^>]*>([\s\S]*?)<\/button>/i;
const CHORD_PAGE = /id=["']chordPage["']/i;
const PRE = /<pre\b[^>]*>([\s\S]*?)<\/pre>/i;

/** Lê os três campos. Não interpreta: quem interpreta é `formatCifraClub`. */
export function extractCifraClubPage(html: string): CifraClubPageFields {
  const tone = TONE_BUTTON.exec(html)?.[1] ?? null;
  const capo = CAPO_BUTTON.exec(html)?.[1] ?? null;
  const anchor = CHORD_PAGE.exec(html);
  const body = anchor ? (PRE.exec(html.slice(anchor.index))?.[1] ?? null) : null;
  return { tone, capo, body };
}

/**
 * true só para `https`, host `www.cifraclub.com.br` ou `cifraclub.com.br`, sem usuário, senha
 * nem porta, e caminho com pelo menos dois segmentos (`/banda/musica/`). `/busca/?q=...` é recusado.
 */
export function isCifraClubPageUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    const segments = url.pathname.split('/').filter(Boolean);
    return (
      url.protocol === 'https:' &&
      HOSTS.has(url.hostname) &&
      url.username === '' &&
      url.password === '' &&
      url.port === '' &&
      segments.length >= 2
    );
  } catch {
    return false;
  }
}
