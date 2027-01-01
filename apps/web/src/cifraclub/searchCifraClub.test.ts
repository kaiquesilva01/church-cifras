import { describe, expect, it, vi } from 'vitest';
import { searchCifraClub } from './searchCifraClub';

// Payload sintético, no formato do Solr (https://solr.sscdn.co/cc/c7/?q=...).
const PAGE_WITH_ONE = JSON.stringify({
  response: {
    docs: [
      {
        txt: 'Canção Inventada',
        url: 'cancao-inventada',
        art: 'Banda Fictícia',
        dns: 'banda-ficticia',
      },
    ],
  },
});

function fakeFetch(res: { ok?: boolean; status?: number; text?: string } = {}) {
  return vi.fn<typeof fetch>(
    async () =>
      ({
        ok: res.ok ?? true,
        status: res.status ?? 200,
        text: async () => res.text ?? PAGE_WITH_ONE,
      }) as unknown as Response,
  );
}

describe('searchCifraClub', () => {
  it('pede a busca ao Solr e devolve os candidatos', async () => {
    const f = fakeFetch();
    const out = await searchCifraClub('  Canção   Inventada ', { fetch: f });
    const [url] = f.mock.calls[0]!;
    expect(String(url)).toBe(
      `https://solr.sscdn.co/cc/c7/?q=${encodeURIComponent('Canção Inventada')}&wt=json`,
    );
    expect(out).toEqual([
      {
        title: 'Canção Inventada',
        artist: 'Banda Fictícia',
        url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
      },
    ]);
  });
  it('query inválida não chama o fetch', async () => {
    const f = fakeFetch();
    await expect(searchCifraClub(' a ', { fetch: f })).rejects.toMatchObject({
      code: 'invalid-query',
    });
    expect(f).not.toHaveBeenCalled();
  });
  it('HTTP não-2xx vira unavailable com status', async () => {
    await expect(
      searchCifraClub('abc', { fetch: fakeFetch({ ok: false, status: 503 }) }),
    ).rejects.toMatchObject({ code: 'unavailable', status: 503 });
  });
  it('resposta sem resultados é lista vazia', async () => {
    await expect(
      searchCifraClub('abc', { fetch: fakeFetch({ text: '{"response":{"docs":[]}}' }) }),
    ).resolves.toEqual([]);
  });
  it('erro de rede vira unavailable sem status', async () => {
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(searchCifraClub('abc', { fetch: f })).rejects.toMatchObject({
      code: 'unavailable',
      status: undefined,
    });
  });
});
