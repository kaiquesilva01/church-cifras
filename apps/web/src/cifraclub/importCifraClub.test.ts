import { describe, expect, it, vi } from 'vitest';
import type { PageSource } from './pageSources';
import { importCifraClubPage } from './importCifraClub';
import { JINA_MARKDOWN } from './__fixtures__/jina';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';
const fixedSource = (
  name: PageSource['name'],
  tier: PageSource['tier'],
  html: string,
): PageSource => ({
  name,
  tier,
  buildUrl: (t: string) => `https://proxy.invalido/${name}?u=${encodeURIComponent(t)}`,
  readBody: async () => html,
});

describe('importCifraClubPage', () => {
  it('pelo Markdown do Jina: texto da cifra com tom, capotraste e fonte, sem avisos', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('x'));
    const out = await importCifraClubPage(URL_OK, {
      fetch: fetchFn,
      sources: [fixedSource('jina', 'primary', JINA_MARKDOWN)],
    });
    expect(out.url).toBe(URL_OK);
    expect(out.source).toBe('jina');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 4ª casa');
    expect(out.text).toContain('[Intro] Dm  Gm7');
    expect(out.warnings).toEqual([]);
  });
  it('pelo HTML de uma fallback: mesmo formato de saída', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('x'));
    const out = await importCifraClubPage(URL_OK, {
      fetch: fetchFn,
      sources: [
        fixedSource('jina', 'primary', 'sem cifra'),
        fixedSource('codetabs', 'fallback', PAGE),
      ],
    });
    expect(out.source).toBe('codetabs');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 4ª casa');
  });
});
