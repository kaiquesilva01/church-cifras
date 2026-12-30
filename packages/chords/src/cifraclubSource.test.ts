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

const JINA_ERROR_WITH_HTML_CHORDS = [
  'Title: Página Inventada',
  'Warning: Target URL returned error 404: Not Found',
  '<html><body>',
  '  <button type="button" data-anchor="--chord-tone">Dm</button>',
  '  <main id="chordPage"><article>',
  '    <pre><div>[Intro] <b data-chord-name="Dm">Dm</b></div><div>Vento leve pela janela</div></pre>',
  '  </article></main>',
  '</body></html>',
].join('\n');

describe('extractCifraFromResponse: aviso de erro do Jina', () => {
  it('aviso do Jina vence o HTML com cifra: tudo null', () => {
    expect(extractCifraFromResponse(JINA_ERROR_WITH_HTML_CHORDS)).toEqual({
      tone: null,
      capo: null,
      body: null,
    });
  });
});
