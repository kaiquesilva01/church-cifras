import { formatCifraClub, type CifraClubText } from '@cifras/chords';
import { fetchCifraClubFields, type FetchPageDeps } from './fetchPage';
import type { PageSourceName } from './pageSources';

/** fetchCifraClubFields + formatCifraClub. Não grava nada e não tem UI. */
export async function importCifraClubPage(
  url: string,
  deps: FetchPageDeps,
): Promise<CifraClubText & { url: string; source: PageSourceName }> {
  const page = await fetchCifraClubFields(url, deps);
  const formatted = formatCifraClub({ tone: page.tone, capo: page.capo, body: page.body });
  return { ...formatted, url, source: page.source };
}
