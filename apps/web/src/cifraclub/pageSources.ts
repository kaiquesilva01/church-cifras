export type PageSourceName =
  'jina' | 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** `primary` é tentada sozinha e primeiro; `fallback` só depois, em corrida. */
  readonly tier: 'primary' | 'fallback';
  /** Cabeçalhos extras da requisição. Só o Jina usa: `X-Return-Format: html`. */
  readonly headers?: Readonly<Record<string, string>>;
  /** URL da fonte para a página-alvo (já validada). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

const readText = (res: Response) => res.text();

/** Jina em modo HTML: fonte principal da busca e da extração. */
export const JINA_SOURCE: PageSource = {
  name: 'jina',
  tier: 'primary',
  headers: { 'X-Return-Format': 'html' },
  buildUrl: (target) => `https://r.jina.ai/${target}`,
  readBody: readText,
};

const FALLBACK_SOURCES: readonly PageSource[] = [
  {
    name: 'allorigins-raw',
    tier: 'fallback',
    buildUrl: (target) => `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
    readBody: readText,
  },
  {
    name: 'allorigins-get',
    tier: 'fallback',
    buildUrl: (target) => `https://api.allorigins.win/get?url=${encodeURIComponent(target)}`,
    readBody: async (res) => {
      const json: unknown = JSON.parse(await res.text());
      const contents = (json as { contents?: unknown } | null)?.contents;
      if (typeof contents !== 'string') throw new Error('allorigins-get sem contents');
      return contents;
    },
  },
  {
    name: 'codetabs',
    tier: 'fallback',
    buildUrl: (target) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}`,
    readBody: readText,
  },
  {
    name: 'corsproxy',
    tier: 'fallback',
    buildUrl: (target) => `https://corsproxy.io/?${encodeURIComponent(target)}`,
    readBody: readText,
  },
];

/** `[JINA_SOURCE, ...fallbacks]`. */
export const PAGE_SOURCES: readonly PageSource[] = [JINA_SOURCE, ...FALLBACK_SOURCES];
