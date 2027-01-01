import { CifraClubError, normalizeQuery, type CifraClubWarning } from '@cifras/chords';

/** Busca válida pela régua de `normalizeQuery` (2 a 100 caracteres após o trim). */
export function canSearch(query: string): boolean {
  try {
    normalizeQuery(query);
    return true;
  } catch {
    return false;
  }
}

/** Extração parcial: algum aviso além de `missing-body` (D26, §4). */
export function isPartial(warnings: readonly CifraClubWarning[]): boolean {
  return warnings.some((w) => w !== 'missing-body');
}

const GENERIC = 'Não foi possível buscar a cifra agora.';

/** Mensagem de erro da busca e da extração (D26). Só códigos lançados nesse caminho. */
export function extractionMessage(err: unknown): string {
  if (err instanceof CifraClubError) {
    switch (err.code) {
      case 'invalid-url':
        return 'Essa página não é do Cifra Club.';
      case 'invalid-query':
        return 'Digite entre 2 e 100 caracteres para buscar.';
      case 'unavailable':
        return GENERIC;
      default:
        return GENERIC;
    }
  }
  return GENERIC;
}
