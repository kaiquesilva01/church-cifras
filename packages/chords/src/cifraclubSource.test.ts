import { describe, expect, it } from 'vitest';
import { extractCifraFromResponse } from './cifraclubSource';
import { HTML_ERROR_PAGE, MD_PAGE, MD_WITHOUT_CHORDS } from './__tests__/cifraclubMarkdownFixtures';
import { PAGE_HTML, TONE_HTML } from './__tests__/cifraclubPageFixtures';

describe('extractCifraFromResponse', () => {
  it('HTML com a cifra vai pelo extrator de HTML', () => {
    expect(extractCifraFromResponse(PAGE_HTML)).toMatchObject({ tone: TONE_HTML });
  });

  it('Markdown com a cifra vai pelo extrator de Markdown', () => {
    expect(extractCifraFromResponse(MD_PAGE).body).toContain('[Abertura Zeta]');
  });

  it('página de erro em HTML não vira cifra', () => {
    expect(extractCifraFromResponse(HTML_ERROR_PAGE).body).toBeNull();
  });

  it('Markdown sem acordes não vira cifra', () => {
    expect(extractCifraFromResponse(MD_WITHOUT_CHORDS).body).toBeNull();
  });
});
