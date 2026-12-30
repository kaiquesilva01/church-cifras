import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { searchCifraClub } from './searchCifraClub';

// Payload sintético, na mesma escapagem do Next.js (ver fixture da Tarefa 4).
const PAGE_WITH_ONE =
  '<script>self.__next_f.push([1,"{\\"songs\\":[{\\"id\\":1,\\"name\\":\\"Canção Inventada\\",\\"url\\":\\"cancao-inventada\\",\\"artist\\":{\\"id\\":10,\\"name\\":\\"Banda Fictícia\\",\\"url\\":\\"banda-ficticia\\"}}]}"])</script>';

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
  it('pede o alvo de busca ao Jina com X-Return-Format: html e devolve os candidatos', async () => {
    const f = fakeFetch();
    const out = await searchCifraClub('  Canção   Inventada ', { fetch: f });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe(
      `https://r.jina.ai/https://www.cifraclub.com.br/?q=${encodeURIComponent('Canção Inventada')}`,
    );
    expect((init as RequestInit).headers).toMatchObject({ 'X-Return-Format': 'html' });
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
  it('aviso de erro do Jina vira unavailable, não lista vazia (R-B2)', async () => {
    const warn = 'Title: x\nWarning: Target URL returned error 403: Forbidden\n' + PAGE_WITH_ONE;
    await expect(
      searchCifraClub('abc', { fetch: fakeFetch({ text: warn }) }),
    ).rejects.toBeInstanceOf(CifraClubError);
  });
  it('página sem resultado é lista vazia', async () => {
    await expect(
      searchCifraClub('abc', { fetch: fakeFetch({ text: '<html></html>' }) }),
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
