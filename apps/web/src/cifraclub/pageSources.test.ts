import { describe, expect, it } from 'vitest';
import { JINA_SOURCE, PAGE_SOURCES, type PageSourceName } from './pageSources';

const TARGET = 'https://www.cifraclub.com.br/banda-inventada/musica-inventada/';
const byName = (name: PageSourceName) => PAGE_SOURCES.find((s) => s.name === name)!;

describe('PAGE_SOURCES', () => {
  it('tem as cinco fontes; o Jina é a única primária e vem primeiro', () => {
    expect(PAGE_SOURCES.map((s) => s.name)).toEqual([
      'jina',
      'allorigins-raw',
      'allorigins-get',
      'codetabs',
      'corsproxy',
    ]);
    expect(PAGE_SOURCES[0]).toBe(JINA_SOURCE);
    expect(PAGE_SOURCES.filter((s) => s.tier === 'primary').map((s) => s.name)).toEqual(['jina']);
  });
  it('o Jina pede o modo HTML por header; nenhuma fallback tem headers', () => {
    expect(JINA_SOURCE.headers).toEqual({ 'X-Return-Format': 'html' });
    for (const s of PAGE_SOURCES.filter((s) => s.name !== 'jina')) {
      expect(s.headers, s.name).toBeUndefined();
    }
  });
  it('cada buildUrl monta a URL da fonte, com o alvo escapado onde o proxy usa query string', () => {
    expect(byName('jina').buildUrl(TARGET)).toBe(`https://r.jina.ai/${TARGET}`);
    expect(byName('allorigins-raw').buildUrl(TARGET)).toBe(
      `https://api.allorigins.win/raw?url=${encodeURIComponent(TARGET)}`,
    );
    expect(byName('allorigins-get').buildUrl(TARGET)).toBe(
      `https://api.allorigins.win/get?url=${encodeURIComponent(TARGET)}`,
    );
    expect(byName('codetabs').buildUrl(TARGET)).toBe(
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(TARGET)}`,
    );
    expect(byName('corsproxy').buildUrl(TARGET)).toBe(
      `https://corsproxy.io/?${encodeURIComponent(TARGET)}`,
    );
  });
  it('readBody de allorigins-get lê o JSON e devolve contents', async () => {
    const res = new Response(JSON.stringify({ contents: '<html>x</html>' }));
    await expect(byName('allorigins-get').readBody(res)).resolves.toBe('<html>x</html>');
  });
  it('readBody de allorigins-get lança se contents não é texto', async () => {
    const res = new Response(JSON.stringify({ contents: null }));
    await expect(byName('allorigins-get').readBody(res)).rejects.toThrow();
  });
  it('readBody do Jina e dos proxies HTML devolve o texto da resposta', async () => {
    await expect(byName('jina').readBody(new Response('Title: x'))).resolves.toBe('Title: x');
    await expect(byName('codetabs').readBody(new Response('<p>oi</p>'))).resolves.toBe('<p>oi</p>');
  });
});
