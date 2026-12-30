// Texto inventado, no formato típico de um leitor de página (Markdown). Sem letra real.
export const MD_TONE = 'Ebm';
export const MD_CAPO = '4ª casa';

export const MD_PAGE = [
  'Title: Canção Sintética Zeta - Conjunto Exemplo',
  '',
  'URL Source: https://www.cifraclub.com.br/conjunto-exemplo/cancao-sintetica-zeta/',
  '',
  'Markdown Content:',
  '# Canção Sintética Zeta - Conjunto Exemplo',
  '',
  `**Tom:** ${MD_TONE}`,
  `**Capotraste:** ${MD_CAPO}`,
  '',
  '\\[Abertura Zeta\\] Dm  Gm7  Bb',
  '',
  '\\[Ponte Inventada\\]',
  '',
  '    Dm            Gm7',
  'Lavanda dourada sobre o telhado',
  '',
  'Composição: Autora Imaginária',
  'Cifra Club PRO',
].join('\n');

// Página de erro em HTML: o combinador não pode tomá-la por cifra.
export const HTML_ERROR_PAGE = '<html><body><h1>Erro de teste sintético</h1></body></html>';

// Markdown sem nenhuma linha de acordes: sem cifra.
export const MD_WITHOUT_CHORDS =
  'Title: Texto de exemplo zeta\n\nMarkdown Content:\nFrase solta sintética sem acordes.';

// Jina Reader devolve 200 mesmo quando a URL-alvo deu erro no destino, com este aviso
// embutido antes da página de erro (ex.: shell de 404 do Cifra Club, com nav/rodapé reais
// que o classificador de linhas poderia confundir com corpo de cifra).
export const MD_JINA_TARGET_404 = [
  'Title: Cifra Club',
  '',
  'URL Source: https://www.cifraclub.com.br/conjunto-exemplo/musica-inexistente-zeta/',
  '',
  'Warning: Target URL returned error 404: Not Found',
  '',
  'Markdown Content:',
  '[Todos artistas](https://www.cifraclub.com.br/explorar/artistas/)',
  '',
  'Vish! Alguém pegou todas as nossas palhetas.',
].join('\n');
