// __fixtures__/jina.ts: HTML inventado, no formato do Jina em modo HTML. Sem letra real.
export const JINA_HTML = `<html><body>
  <button type="button" data-anchor="--chord-tone">Dm</button>
  <button type="button" data-anchor="--chord-capo">4ª casa</button>
  <main id="chordPage"><article>
    <pre data-chord-content="true"><div>[Intro] <b data-chord-name="Dm">Dm</b>  <b data-chord-name="Gm7">Gm7</b></div><div>Vento leve pela janela</div></pre>
  </article></main>
</body></html>`;

// Reserva (Markdown do Jina, quando o header é ignorado). Sem letra real.
export const JINA_MARKDOWN = [
  'Title: Música Inventada - Banda Fictícia',
  '',
  'Markdown Content:',
  '**Tom:** Dm',
  '**Capotraste:** 4ª casa',
  '',
  '\\[Intro\\] Dm  Gm7',
  '',
  '    Dm            Gm7',
  'Vento leve pela janela',
  '',
  'Composição: Autor Inventado',
].join('\n');

// R-P7: Markdown com acordes colados na linha da letra (formato sem o header). Documentar, não aprovar.
export const JINA_MARKDOWN_GLUED = [
  'Title: Música Inventada - Banda Fictícia',
  '',
  'Markdown Content:',
  '\\[Intro\\] Dm  Gm7 Vento leve pela janela',
].join('\n');
