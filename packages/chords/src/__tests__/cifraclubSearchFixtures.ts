// Resposta Solr sintética (https://solr.sscdn.co/cc/c7/?q=...). Nomes inventados.
export function solrSearchPage(docs: unknown[]): string {
  return JSON.stringify({ response: { numFound: docs.length, start: 0, docs } });
}

export const SONG_A = {
  txt: 'Canção Inventada',
  url: 'cancao-inventada',
  art: 'Banda Fictícia',
  dns: 'banda-ficticia',
};
export const SONG_B = {
  txt: 'Outra Faixa',
  url: 'outra-faixa',
  art: 'Grupo Imaginário',
  dns: 'grupo-imaginario',
};
export const SONG_BAD_SLUG = {
  txt: 'Faixa Torta',
  url: 'faixa torta', // espaço: fora do padrão de slug, descartada
  art: 'Banda Fictícia',
  dns: 'banda-ficticia',
};
