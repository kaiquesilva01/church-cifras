import { describe, expect, it } from 'vitest';
import { MAX_CANDIDATES, parseGeminiCandidates } from './parseCandidates';

const TEXT = [
  'ITEM | Nome | Artista | URL',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  '**2** | **Outra Letra** | Grupo Teste | https://cifraclub.com.br/grupo-teste/outra-letra/.',
  'texto solto sem link',
  'ITEM | Fora | Ninguém | https://exemplo.invalido/x/y/',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  'ITEM | Sem link | Alguém |',
  'ITEM |  | Alguém | https://www.cifraclub.com.br/alguem/sem-titulo/',
  '| ITEM | Tabela | Markdown | https://www.cifraclub.com.br/tabela/markdown/ |',
  '1. Link | [Título com link](https://www.cifraclub.com.br/banda-link/titulo-link/) | Artista Link',
  'ITEM | Entre aspas | Banda | <https://www.cifraclub.com.br/banda-aspas/entre-aspas/>',
].join('\n');

describe('parseGeminiCandidates', () => {
  it('lê só as linhas válidas, normaliza o host, sem duplicar', () => {
    expect(parseGeminiCandidates(TEXT)).toEqual([
      {
        title: 'Canção Inventada',
        artist: 'Banda Fictícia',
        url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
      },
      {
        title: 'Outra Letra',
        artist: 'Grupo Teste',
        url: 'https://www.cifraclub.com.br/grupo-teste/outra-letra/',
      },
      { title: 'Tabela', artist: 'Markdown', url: 'https://www.cifraclub.com.br/tabela/markdown/' },
      {
        title: 'Título com link',
        artist: 'Artista Link',
        url: 'https://www.cifraclub.com.br/banda-link/titulo-link/',
      },
      {
        title: 'Entre aspas',
        artist: 'Banda',
        url: 'https://www.cifraclub.com.br/banda-aspas/entre-aspas/',
      },
    ]);
  });
  it('a mesma música com e sem www é um candidato só', () => {
    const out = parseGeminiCandidates(
      'ITEM | A | B | https://cifraclub.com.br/x/y/\nITEM | A | B | https://www.cifraclub.com.br/x/y/',
    );
    expect(out).toHaveLength(1);
  });
  it('texto vazio ou sem linha válida devolve []', () => {
    expect(parseGeminiCandidates('')).toEqual([]);
    expect(parseGeminiCandidates('nenhum resultado encontrado')).toEqual([]);
  });
  it('limita a MAX_CANDIDATES e mantém a ordem', () => {
    const many = Array.from(
      { length: MAX_CANDIDATES + 3 },
      (_, i) =>
        `ITEM | Faixa ${i} | Artista ${i} | https://www.cifraclub.com.br/artista-${i}/musica-${i}/`,
    ).join('\n');
    const out = parseGeminiCandidates(many);
    expect(out).toHaveLength(MAX_CANDIDATES);
    expect(out[0]!.title).toBe('Faixa 0');
  });
  it('artista vazio é aceito como string vazia', () => {
    expect(
      parseGeminiCandidates('ITEM | Título | | https://www.cifraclub.com.br/banda/titulo/'),
    ).toEqual([{ title: 'Título', artist: '', url: 'https://www.cifraclub.com.br/banda/titulo/' }]);
  });
});
