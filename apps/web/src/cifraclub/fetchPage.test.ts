import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';
import { fetchCifraClubFields } from './fetchPage';
import { JINA_HTML, JINA_MARKDOWN, JINA_MARKDOWN_GLUED } from './__fixtures__/jina';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

// Fonte falsa: o nome vai no caminho do proxy, para o fakeFetch saber quem está chamando.
function source(name: PageSourceName, tier: PageSource['tier'], body: string | Error): PageSource {
  return {
    name,
    tier,
    buildUrl: (t: string) => `https://proxy.invalido/${name}?u=${encodeURIComponent(t)}`,
    readBody: async () => {
      if (body instanceof Error) throw body;
      return body;
    },
  };
}

// Atraso por fonte (ms). Quem recebe abort rejeita, como um fetch real cancelado.
function fakeFetch(delays: Partial<Record<PageSourceName, number>> = {}) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const name = new URL(String(input)).pathname.slice(1) as PageSourceName;
    const delay = delays[name] ?? 0;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delay);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted'));
      });
    });
    return new Response('x', { status: 200 });
  });
}

describe('fetchCifraClubFields', () => {
  it('o Jina vence sozinho com o HTML: não chama as fallbacks', async () => {
    const f = fakeFetch();
    const sources = [
      source('jina', 'primary', JINA_HTML),
      source('codetabs', 'fallback', PAGE),
    ];
    const out = await fetchCifraClubFields(URL_OK, { fetch: f, sources });
    expect(out).toMatchObject({ source: 'jina', tone: 'Dm', capo: '4ª casa' });
    // Com o HTML do Jina, o body cru é innerHTML: a string de texto puro não aparece aqui.
    expect(out.body).toContain('[Intro]');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('a busca da página manda o header X-Return-Format: html ao Jina (PAGE_SOURCES real)', async () => {
    const f = vi.fn<typeof fetch>(async () => new Response(JINA_HTML, { status: 200 }));
    await fetchCifraClubFields(URL_OK, { fetch: f });
    expect(f).toHaveBeenCalled();
    expect((f.mock.calls[0]![1] as RequestInit).headers).toEqual({ 'X-Return-Format': 'html' });
  });
  it('reserva: Jina devolve o Markdown (header ignorado) e ainda vence', async () => {
    const sources = [
      source('jina', 'primary', JINA_MARKDOWN),
      source('codetabs', 'fallback', PAGE),
    ];
    await expect(
      fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources }),
    ).resolves.toMatchObject({ source: 'jina', tone: 'Dm', capo: '4ª casa' });
  });
  // Registro de limitação aceita (R-P7), não critério de aprovação: a pessoa aceitou esse risco
  // em 2026-12-30 e decidiu não investir em separar acordes da letra heuristicamente agora.
  it('reserva (Markdown sem header): acorde e letra ficam juntos quando colados na mesma linha — degradação aceita (R-P7), não bloqueia', async () => {
    const sources = [source('jina', 'primary', JINA_MARKDOWN_GLUED)];
    const out = await fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources });
    expect(out.body).toContain('Dm  Gm7 Vento leve pela janela');
  });
  it('se o Jina falha, a corrida das fallbacks decide pela primeira válida', async () => {
    const sources = [
      source('jina', 'primary', 'página sem cifra'),
      source('codetabs', 'fallback', PAGE),
      source('corsproxy', 'fallback', '<html></html>'),
    ];
    await expect(
      fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources }),
    ).resolves.toMatchObject({ source: 'codetabs' });
  });
  it('cancela as fallbacks ao vencer uma', async () => {
    const f = fakeFetch({ 'allorigins-raw': 5000 });
    const sources = [
      source('jina', 'primary', 'sem cifra'),
      source('codetabs', 'fallback', PAGE),
      source('allorigins-raw', 'fallback', PAGE),
    ];
    await fetchCifraClubFields(URL_OK, { fetch: f, sources });
    const slowCall = f.mock.calls.find(([input]) => String(input).includes('/allorigins-raw'));
    expect((slowCall?.[1] as RequestInit).signal?.aborted).toBe(true);
  });
  it('timeout do Jina cai para as fallbacks', async () => {
    const sources = [
      source('jina', 'primary', JINA_HTML),
      source('codetabs', 'fallback', PAGE),
    ];
    const f = fakeFetch({ jina: 1000 });
    await expect(
      fetchCifraClubFields(URL_OK, { fetch: f, sources, timeoutMs: 10 }),
    ).resolves.toMatchObject({ source: 'codetabs' });
  });
  it('fonte que lança erro de leitura é ignorada', async () => {
    const sources = [
      source('jina', 'primary', new Error('falha de leitura')),
      source('corsproxy', 'fallback', PAGE),
    ];
    await expect(
      fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources }),
    ).resolves.toMatchObject({ source: 'corsproxy' });
  });
  it('nenhuma fonte válida -> unavailable', async () => {
    const sources = [
      source('jina', 'primary', 'sem cifra'),
      source('codetabs', 'fallback', '<html></html>'),
    ];
    await expect(
      fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources }),
    ).rejects.toBeInstanceOf(CifraClubError);
  });
  it('URL fora da allowlist -> invalid-url, sem chamada', async () => {
    const f = fakeFetch();
    await expect(
      fetchCifraClubFields('https://evil.test/x/y/', {
        fetch: f,
        sources: [source('jina', 'primary', JINA_HTML)],
      }),
    ).rejects.toMatchObject({ code: 'invalid-url' });
    expect(f).not.toHaveBeenCalled();
  });
});
