import { formatCifraClub } from '@cifras/chords';
import type { CifraClubCandidate } from '@cifras/chords';
import type { ImportedPage } from './useCifraClubSearch';

/** Página extraída de teste, montada pelo mesmo `formatCifraClub` da produção. */
export function pageOf(input: {
  tone?: string | null;
  capo?: string | null;
  body?: string;
  warnings?: ImportedPage['warnings'];
  url?: string;
}): ImportedPage {
  const formatted = formatCifraClub({
    tone: input.tone ?? null,
    capo: input.capo ?? null,
    body: input.body ?? 'G  C\nSonda-me, Senhor\n\nAm  F\nLetra da segunda linha',
  });
  return {
    ...formatted,
    warnings: input.warnings ?? formatted.warnings,
    url: input.url ?? 'https://www.cifraclub.com.br/aline-barros/sonda-me/',
    source: 'jina',
  };
}

export const CANDIDATE: CifraClubCandidate = {
  title: 'Sonda-me',
  artist: 'Aline Barros',
  url: 'https://www.cifraclub.com.br/aline-barros/sonda-me/',
};
