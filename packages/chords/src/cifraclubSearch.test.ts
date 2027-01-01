import { describe, expect, it } from 'vitest';
import {
  parseCifraClubSearch,
  normalizeQuery,
  cifraClubSearchTarget,
  MAX_CANDIDATES,
} from './cifraclubSearch';
import { CifraClubError } from './cifraclubErrors';
import { SONG_A, SONG_B, SONG_BAD_SLUG, solrSearchPage } from './__tests__/cifraclubSearchFixtures';

describe('parseCifraClubSearch', () => {
  it('lê os docs do Solr e monta a URL da página com artista/música', () => {
    expect(parseCifraClubSearch(solrSearchPage([SONG_A, SONG_B]))).toEqual([
      {
        title: 'Canção Inventada',
        artist: 'Banda Fictícia',
        url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
      },
      {
        title: 'Outra Faixa',
        artist: 'Grupo Imaginário',
        url: 'https://www.cifraclub.com.br/grupo-imaginario/outra-faixa/',
      },
    ]);
  });
  it('descarta o item com slug fora do padrão e segue com os outros', () => {
    expect(parseCifraClubSearch(solrSearchPage([SONG_BAD_SLUG, SONG_A]))).toHaveLength(1);
  });
  it('dedupe pela URL: [SONG_A, SONG_A, SONG_B] dá 2 itens', () => {
    expect(parseCifraClubSearch(solrSearchPage([SONG_A, SONG_A, SONG_B]))).toHaveLength(2);
  });
  it('limite de MAX_CANDIDATES: mais itens distintos que o máximo são cortados', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 5 }, (_, i) => ({
      ...SONG_A,
      url: `m-${i}`,
    }));
    expect(parseCifraClubSearch(solrSearchPage(many))).toHaveLength(MAX_CANDIDATES);
  });
  it('sem response.docs, lista vazia (válido)', () => {
    expect(parseCifraClubSearch('{}')).toEqual([]);
  });
  it('docs não é array, lista vazia', () => {
    expect(parseCifraClubSearch('{"response":{"docs":"x"}}')).toEqual([]);
  });
  it('array vazio é lista vazia', () => {
    expect(parseCifraClubSearch(solrSearchPage([]))).toEqual([]);
  });
  it('JSON inválido não lança e devolve lista vazia', () => {
    expect(() => parseCifraClubSearch('{not json')).not.toThrow();
    expect(parseCifraClubSearch('{not json')).toEqual([]);
  });
});

describe('normalizeQuery', () => {
  it('tira espaços das pontas e colapsa o do meio', () => {
    expect(normalizeQuery('  Canção   inventada ')).toBe('Canção inventada');
  });
  it('menos de 2 caracteres é invalid-query', () => {
    expect(() => normalizeQuery(' a ')).toThrow(CifraClubError);
  });
  it('mais de 100 caracteres é invalid-query', () => {
    expect(() => normalizeQuery('x'.repeat(101))).toThrow(CifraClubError);
    try {
      normalizeQuery('x'.repeat(101));
    } catch (e) {
      expect(e).toMatchObject({ code: 'invalid-query' });
    }
  });
});

describe('cifraClubSearchTarget', () => {
  it('codifica a query no parâmetro q da busca do Solr', () => {
    expect(cifraClubSearchTarget('A & B')).toBe(
      'https://solr.sscdn.co/cc/c7/?q=A%20%26%20B&wt=json',
    );
  });
});
