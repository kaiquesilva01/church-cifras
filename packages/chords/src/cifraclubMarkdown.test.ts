import { describe, expect, it } from 'vitest';
import { extractCifraFromMarkdown } from './cifraclubMarkdown';
import {
  MD_CAPO,
  MD_JINA_TARGET_404,
  MD_PAGE,
  MD_TONE,
  MD_WITHOUT_CHORDS,
} from './__tests__/cifraclubMarkdownFixtures';

describe('extractCifraFromMarkdown', () => {
  it('lê tom e capotraste mesmo com negrito', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.tone).toBe(MD_TONE);
    expect(f.capo).toBe(MD_CAPO);
  });

  it('o corpo começa na primeira seção, sem o cabeçalho, e inclui acordes e letra', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.body).not.toBeNull();
    expect(f.body!.startsWith('[Abertura Zeta] Dm  Gm7  Bb')).toBe(true);
    expect(f.body).toContain('    Dm            Gm7');
    expect(f.body).toContain('Lavanda dourada sobre o telhado');
    expect(f.body).not.toContain('Title:');
    expect(f.body).not.toContain('Tom:');
  });

  it('para no rodapé de composição', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.body).not.toContain('Composição');
    expect(f.body).not.toContain('Cifra Club PRO');
  });

  it('sem linha de acordes, body é null', () => {
    expect(extractCifraFromMarkdown(MD_WITHOUT_CHORDS).body).toBeNull();
  });

  it('aviso do Jina de erro na URL-alvo vira tudo null, mesmo com nav/rodapé reais no corpo', () => {
    const f = extractCifraFromMarkdown(MD_JINA_TARGET_404);
    expect(f).toEqual({ tone: null, capo: null, body: null });
  });

  it('capotraste ausente vira null', () => {
    const semCapo = MD_PAGE.replace(/\*\*Capotraste:\*\*.*\n/, '');
    expect(extractCifraFromMarkdown(semCapo).capo).toBeNull();
  });

  it('tira escapes do Markdown dos colchetes', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.body).toContain('[Ponte Inventada]');
    expect(f.body).not.toContain('\\[');
  });
});
