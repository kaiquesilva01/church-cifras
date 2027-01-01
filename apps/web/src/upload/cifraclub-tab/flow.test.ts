import { describe, expect, it } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { canSearch, extractionMessage, isPartial } from './flow';

describe('canSearch', () => {
  it('aceita de 2 a 100 caracteres depois do trim', () => {
    expect(canSearch('ab')).toBe(true);
    expect(canSearch('  Sonda-me  ')).toBe(true);
    expect(canSearch('a'.repeat(100))).toBe(true);
  });

  it('recusa menos de 2 e mais de 100 caracteres, com a régua de normalizeQuery', () => {
    expect(canSearch('')).toBe(false);
    expect(canSearch('   ')).toBe(false);
    expect(canSearch('a')).toBe(false);
    expect(canSearch('a'.repeat(101))).toBe(false);
  });
});

describe('isPartial', () => {
  it('é falso sem warnings ou só com missing-body', () => {
    expect(isPartial([])).toBe(false);
    expect(isPartial(['missing-body'])).toBe(false);
  });

  it('é verdadeiro com qualquer outro warning', () => {
    expect(isPartial(['missing-tone'])).toBe(true);
    expect(isPartial(['unknown-key'])).toBe(true);
    expect(isPartial(['ambiguous-line'])).toBe(true);
    expect(isPartial(['missing-body', 'missing-tone'])).toBe(true);
  });
});

describe('extractionMessage (D26)', () => {
  it('unavailable: não foi possível buscar agora', () => {
    expect(extractionMessage(new CifraClubError('unavailable'))).toBe(
      'Não foi possível buscar a cifra agora.',
    );
  });

  it('invalid-url: não é do Cifra Club', () => {
    expect(extractionMessage(new CifraClubError('invalid-url'))).toBe(
      'Essa página não é do Cifra Club.',
    );
  });

  it('invalid-query: pede entre 2 e 100 caracteres', () => {
    expect(extractionMessage(new CifraClubError('invalid-query'))).toBe(
      'Digite entre 2 e 100 caracteres para buscar.',
    );
  });

  it('erro desconhecido cai na mensagem genérica de busca', () => {
    expect(extractionMessage(new Error('rede'))).toBe('Não foi possível buscar a cifra agora.');
    expect(extractionMessage('x')).toBe('Não foi possível buscar a cifra agora.');
  });
});
