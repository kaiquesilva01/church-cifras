import { describe, expect, it } from 'vitest';
import { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
import {
  CAPO_HTML,
  PAGE_HTML,
  PAGE_WITHOUT_CAPO,
  PAGE_WITHOUT_PRE,
  TONE_HTML,
} from './__tests__/cifraclubPageFixtures';

describe('extractCifraClubPage', () => {
  it('lê tom, capotraste e o primeiro pre depois de chordPage', () => {
    const f = extractCifraClubPage(PAGE_HTML);
    expect(f.tone).toBe(TONE_HTML);
    expect(f.capo).toBe(CAPO_HTML);
    expect(f.body).toContain('<div><b>F</b>');
    expect(f.body).not.toContain('NAO DEVE SER LIDO');
  });
  it('capotraste ausente vira null', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_CAPO).capo).toBeNull();
  });
  it('sem o pre da cifra, body é null', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_PRE).body).toBeNull();
  });
  it('aceita atributos em outra ordem e aspas simples', () => {
    const html =
      "<button class='x' data-anchor='--chord-tone'>G</button><main id='chordPage'><pre>a</pre></main>";
    expect(extractCifraClubPage(html)).toMatchObject({ tone: 'G', body: 'a' });
  });
  it('HTML vazio devolve tudo null', () => {
    expect(extractCifraClubPage('')).toEqual({ tone: null, capo: null, body: null });
  });
});

describe('isCifraClubPageUrl', () => {
  it.each(['https://www.cifraclub.com.br/banda/musica/', 'https://cifraclub.com.br/banda/musica/'])(
    'aceita %s',
    (url) => expect(isCifraClubPageUrl(url)).toBe(true),
  );

  it.each([
    'http://www.cifraclub.com.br/banda/musica/',
    'https://www.cifraclub.com.br.evil.test/x/y/',
    'https://user:pass@www.cifraclub.com.br/x/y/',
    'https://www.cifraclub.com.br:8443/x/y/',
    'https://www.cifraclub.com.br/',
    'https://www.cifraclub.com.br/banda/',
    'https://www.cifraclub.com.br/busca/?q=abc',
    'not a url',
    '',
  ])('recusa %s', (url) => expect(isCifraClubPageUrl(url)).toBe(false));
});
