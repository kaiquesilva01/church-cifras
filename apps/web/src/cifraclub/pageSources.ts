export type PageSourceName =
  'jina' | 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** `primary` é tentada sozinha e primeiro; `fallback` só depois, em corrida. */
  readonly tier: 'primary' | 'fallback';
  /** URL da fonte para a página-alvo (já validada). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

const readText = (res: Response) => res.text();

export const PAGE_SOURCES: readonly PageSource[] = [
  {
    name: 'jina',
    tier: 'primary',
    buildUrl: (target) => `https://r.jina.ai/${target}`,
    readBody: readText,
  },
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
