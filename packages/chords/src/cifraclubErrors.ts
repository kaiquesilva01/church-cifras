export type CifraClubErrorCode =
  'invalid-url' | 'invalid-query' | 'blocked' | 'not-found' | 'unavailable' | 'not-a-chord-page';

export class CifraClubError extends Error {
  /** Código HTTP quando a resposta chegou; ausente em rede, timeout ou falha de proxy. */
  constructor(
    readonly code: CifraClubErrorCode,
    readonly status?: number,
  ) {
    super(code);
    this.name = 'CifraClubError';
  }
}
