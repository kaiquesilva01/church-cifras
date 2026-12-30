import { describe, expect, it } from 'vitest';
import {
  parseCifraClubSearch,
  normalizeQuery,
  cifraClubSearchTarget,
  MAX_CANDIDATES,
} from './cifraclubSearch';
import { CifraClubError } from './cifraclubErrors';
import { SONG_A, SONG_B, SONG_BAD_SLUG, rscSearchPage } from './__tests__/cifraclubSearchFixtures';

describe('parseCifraClubSearch', () => {
  it('lê o array songs e monta a URL da página com artista/música', () => {
    expect(parseCifraClubSearch(rscSearchPage([SONG_A, SONG_B]))).toEqual([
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
    expect(parseCifraClubSearch(rscSearchPage([SONG_BAD_SLUG, SONG_A]))).toHaveLength(1);
  });
  it('colchete balanceado dentro de nome não quebra a leitura', () => {
    const tricky = { ...SONG_A, id: 4, name: 'Canção [ao vivo] Inventada', url: 'cancao-ao-vivo' };
    expect(parseCifraClubSearch(rscSearchPage([tricky]))[0]?.title).toBe(
      'Canção [ao vivo] Inventada',
    );
  });
  it('aspa ímpar dentro do nome não derruba a leitura (contraexemplo da versão anterior)', () => {
    const odd = { ...SONG_A, id: 5, name: 'Ela disse "oi [ao vivo]', url: 'ela-disse-oi' };
    const out = parseCifraClubSearch(rscSearchPage([odd, SONG_B]));
    expect(out.map((c) => c.title)).toEqual(['Ela disse "oi [ao vivo]', 'Outra Faixa']);
  });
  it('colchete e chave desbalanceados dentro de string são ignorados pelo recorte', () => {
    const unbalanced = { ...SONG_A, id: 6, name: 'Faixa } com [ aberta {', url: 'faixa-aberta' };
    const out = parseCifraClubSearch(rscSearchPage([unbalanced, SONG_B]));
    expect(out.map((c) => c.title)).toEqual(['Faixa } com [ aberta {', 'Outra Faixa']);
  });
  it('sem o array songs, lista vazia (válido)', () => {
    expect(parseCifraClubSearch('<html>sem nada</html>')).toEqual([]);
  });
  it('array vazio é lista vazia', () => {
    expect(parseCifraClubSearch(rscSearchPage([]))).toEqual([]);
  });
  it('payload truncado não lança e devolve lista vazia', () => {
    const truncated = 'self.__next_f.push([1,"{\\"songs\\":[{\\"id\\":1,\\"na';
    expect(() => parseCifraClubSearch(truncated)).not.toThrow();
    expect(parseCifraClubSearch(truncated)).toEqual([]);
  });
  it('chave que termina em songs não casa (topsongs)', () => {
    const decoy = rscSearchPage([SONG_A]).replace('songs', 'topsongs');
    expect(parseCifraClubSearch(decoy)).toEqual([]);
  });
  it('dedupe pela URL: [SONG_A, SONG_A, SONG_B] dá 2 itens', () => {
    expect(parseCifraClubSearch(rscSearchPage([SONG_A, SONG_A, SONG_B]))).toHaveLength(2);
  });
  it('limite de MAX_CANDIDATES: mais itens distintos que o máximo são cortados', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 5 }, (_, i) => ({
      ...SONG_A,
      id: 100 + i,
      url: `m-${i}`,
    }));
    expect(parseCifraClubSearch(rscSearchPage(many))).toHaveLength(MAX_CANDIDATES);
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
  it('codifica a query no parâmetro q da raiz do domínio', () => {
    expect(cifraClubSearchTarget('A & B')).toBe('https://www.cifraclub.com.br/?q=A%20%26%20B');
  });
});
