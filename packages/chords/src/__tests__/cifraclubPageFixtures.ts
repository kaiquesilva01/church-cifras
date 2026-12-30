// Página inventada, com a estrutura do Cifra Club. Sem letra real.
export const TONE_HTML = 'Dm (com forma de F)';
export const CAPO_HTML = '4ª casa';

export const PAGE_HTML = `
<html><body>
  <div class="cabecalho">
    <button data-anchor="--chord-tone" class="btn">${TONE_HTML}</button>
    <button class="btn" data-anchor="--chord-capo">${CAPO_HTML}</button>
  </div>
  <div id="menu"><pre>NAO DEVE SER LIDO</pre></div>
  <main id="chordPage"><article>
    <pre><div><b>F</b>   <b>Bb</b></div><div>Janela sem nome ao vento</div></pre>
  </article></main>
</body></html>`;

export const PAGE_WITHOUT_CAPO = PAGE_HTML.replace(
  /<button class="btn" data-anchor="--chord-capo">.*?<\/button>/,
  '',
);

export const PAGE_WITHOUT_PRE =
  '<html><body><main id="chordPage"><article><p>Página sem bloco de acordes</p></article></main></body></html>';
